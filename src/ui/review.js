import { profileNames, kindOf } from "../domain/defaults.js";
import { sheet, group, select, input, esc, fmt, number } from "./survey.js";
import {
  inspect,
  batch,
  id,
  zone,
  zonesReport,
  surface,
} from "../domain/review.js";
import { wallExamples, roofData } from "../domain/constructions.js";
import { thermal, summary } from "./thermal.js";
import { contact, roofs, bases } from "../domain/project.js";
import { sync } from "../domain/shared.js";
import { area } from "../domain/footprint.js";
import { projection } from "../domain/geometry.js";
import { rnd } from "../domain/room.js";
export function verticalInfo(levels, k, n) {
  const r = levels[k][n];
  return [true, false]
    .map((up) => {
      const s = surface(levels, k, n, up);
      if (!s.links.length) return "";
      const parts = s.links
        .map((t) => {
          const near = levels[k + (up ? 1 : -1)][t.index];
          const slab = (up ? r : near).lajeTermica;
          return (
            "<div>" +
            esc(near.nome) +
            " · " +
            fmt(t.area) +
            " m² · " +
            (t.confirmed
              ? "Contato confirmado" +
                (slab ? "<br>" + summary(slab, t.area) : " · sem composição")
              : t.aligned
                ? "Projeção a confirmar"
                : "Cotas diferentes") +
            "</div>"
          );
        })
        .join("");
      return (
        "<h3>" +
        (up ? "Teto" : "Piso") +
        ' por trecho</h3><div class="summary">' +
        parts +
        (s.rest
          ? "<div>Área restante · " +
            fmt(s.rest) +
            " m² · " +
            esc(up ? r.topo : r.piso) +
            "</div>"
          : "") +
        "</div>"
      );
    })
    .join("");
}
export function verticalTools({ levels, floor: k, active: n }, commit) {
  const r = levels[k][n],
    s = surface(levels, k, n, true);
  if (!s.total) return;
  const dlg = sheet(
    "Contato entre pisos",
    verticalInfo(levels, k, n) +
      "<p>Ao confirmar, só a área projetada na mesma cota recebe a condição entre pisos. O piso e a cobertura originais continuam valendo para as sobras. A composição é compartilhada pelos dois lados.</p>" +
      (!s.links.every((t) => t.aligned)
        ? '<p class="attention">Confira o maior pé-direito do pavimento antes de vincular as lajes.</p>'
        : '<button type="button" class="item sel slab">Composição da laje entre pisos</button>'),
    s.links.every((t) => t.aligned)
      ? s.linked
        ? "Desvincular"
        : "Confirmar contato"
      : null,
    () => {
      const next = structuredClone(levels);
      next[k][n].ligarAcima = !s.linked;
      return commit(next);
    },
  );
  const a = dlg.querySelector(".slab");
  if (a)
    a.onclick = () =>
      thermal(
        "Cobertura",
        s.total,
        r.lajeTermica || roofData("Pavimento acima"),
        (d) => {
          const next = structuredClone(levels);
          next[k][n].lajeTermica = d;
          next[k][n].ligarAcima = true;
          if (commit(next) !== false) dlg.close();
        },
      );
}
export function review(state, { commit, locate, energy }) {
  const { levels } = state;
  const rows = inspect(levels, state.clima?.target),
    zones = zonesReport(levels);
  const kinds = [...new Set(rows.flatMap((a) => a.items.map((t) => t.kind)))];
  const body =
    '<div id="selection"><div class="review-head"><b>' +
    rows.length +
    (rows.length === 1 ? " ambiente" : " ambientes") +
    " · " +
    zones.length +
    (zones.length === 1 ? " zona" : " zonas") +
    '</b><button type="button" id="energy">EnergyPlus ↗</button></div>' +
    "<details><summary>Totais informados por zona · sem padrões</summary>" +
    zones
      .map(
        (z) =>
          '<div class="summary"><b>' +
          esc(z.zona) +
          "</b> · " +
          fmt(z.area) +
          " m² · " +
          fmt(z.volume) +
          " m³<br>" +
          z.ambientes.join(" / ") +
          "<br>" +
          z.pessoas +
          " pessoas · " +
          fmt(z.luz + z.equip) +
          " W de luz e equipamentos<br>Ar externo / exaustão / reposição · " +
          fmt(z.ar) +
          " / " +
          fmt(z.exaustao) +
          " / " +
          fmt(z.reposicao) +
          " m³/h" +
          (z.pendentes.length
            ? "<br>Totais parciais · " + z.pendentes.join(", ")
            : "") +
          "</div>",
      )
      .join("") +
    "</details>" +
    group([
      select("level", "Andar", ["Todos", ...levels.map((_, i) => "P" + i)]),
      select("kind", "Pendência", [
        "Todas as salas",
        "Com pendências",
        ...kinds,
      ]),
    ]) +
    '<input name="query" aria-label="Buscar nome ou zona" placeholder="Buscar nome ou zona"><div class="row"><button type="button" id="all">Marcar visíveis</button><button type="button" id="clear">Limpar</button></div><div id="counter"></div><div id="checks"></div></div>' +
    '<section id="batch" hidden><div class="summary" id="selectionSummary"></div>' +
    '<label class="tick"><input type="checkbox" name="number">Numerar por andar e tipo · 101, 102…</label>' +
    group([
      input("prefix", "Prefixo opcional", ""),
      input("height", "Pé-direito (m)", "", 2.4, 8),
    ]) +
    "<details><summary>Pisos e cobertura</summary>" +
    select("vertical", "Lajes com projeção", [
      "Manter",
      "Confirmar contatos",
      "Desvincular",
    ]) +
    "<p>Confirme lajes a partir do andar inferior. A confirmação vale para os dois lados. As condições abaixo valem para a área sem laje vinculada. Ao substituir uma condição, a composição anterior dessa área é retirada.</p>" +
    group([
      select("piso", "Base", ["Manter", ...bases]),
      select("topo", "Cobertura", ["Manter", ...roofs]),
    ]) +
    "</details><details><summary>Uso e zonas</summary>" +
    select("perfil", "Padrão para campos vazios", ["Manter", ...profileNames]) +
    select("copy", "Copiar o perfil sem mudar a zona", [
      "Manter",
      ...rows
        .filter((a) => a.r.uso)
        .map((a) => id(a.k, a.n) + " · " + a.r.nome),
    ]) +
    input("zone", "Zona comum · vazio mantém a atual", "") +
    '<label class="tick"><input type="checkbox" name="individual">Separar em zonas individuais</label>' +
    "</details><details><summary>Fachadas e vidros</summary>" +
    group([
      select("orient", "Fachadas", ["Todas", "N", "L", "S", "O"]),
      select("contact", "Condição", ["Manter", ...contact]),
    ]) +
    select("material", "Paredes externas", [
      "Manter",
      ...Object.keys(wallExamples),
    ]) +
    "<p>O modelo de parede usa valores de exemplo. Para aplicar vidro às janelas externas, preencha os três campos.</p>" +
    group([
      input("U", "U (W/m²·K)", "", 0.001, 100),
      input("SHGC", "SHGC", "", 0.001, 1),
      input("TV", "Transm. visível", "", 0, 1),
      input("fonte", "Fonte do vidro", ""),
    ]) +
    '</details><label class="tick"><input name="keep" type="checkbox" checked>Preservar condições e materiais preenchidos</label></section>';
  const marked = new Set();
  const dlg = sheet(
    "Revisão do projeto",
    body,
    "Revisar lote",
    (v) => {
      if (!marked.size) throw Error("Marque pelo menos um ambiente.");
      if ($("#batch").hidden) {
        switchMode(true);
        return false;
      }
      const glass = [v.U, v.SHGC, v.TV].some(Boolean);
      if (glass && ![v.U, v.SHGC, v.TV, v.fonte.trim()].every(Boolean))
        throw Error("Complete U, SHGC, transmissão visível e fonte.");
      const config = {
        perfil: v.perfil === "Manter" ? "" : v.perfil,
        keep: !!v.keep,
        number: !!v.number,
        prefix: v.prefix.trim(),
        height: number(v.height),
        piso: v.piso === "Manter" ? "" : v.piso,
        topo: v.topo === "Manter" ? "" : v.topo,
        link:
          v.vertical === "Manter"
            ? ""
            : v.vertical === "Confirmar contatos"
              ? "sim"
              : "não",
        use: rows.find((a) => id(a.k, a.n) + " · " + a.r.nome === v.copy)?.r
          .uso,
        zona: v.individual ? "" : v.zone.trim() || undefined,
        orientation: v.orient === "Todas" ? "" : v.orient,
        wall: v.material === "Manter" ? "" : v.material,
        contact: v.contact === "Manter" ? "" : v.contact,
        glass: glass
          ? {
              U: +v.U,
              SHGC: +v.SHGC,
              TV: +v.TV,
              origem: "Estimativa",
              fonte: v.fonte,
            }
          : null,
      };
      const { next, changes } = batch(levels, marked, config);
      if (!changes.length)
        throw Error(
          "Sem mudanças. Confira filtros, proteções e ações selecionadas.",
        );
      const affected = rows.filter(
        (a) => JSON.stringify(a.r) !== JSON.stringify(next[a.k][a.n]),
      );
      const after = inspect(next);
      const extra = after.filter((a, i) =>
        a.items.some(
          (t) =>
            t.kind === "Geometria" &&
            !rows[i].items.some((old) => old.text === t.text),
        ),
      );
      const removed = changes.filter((line) =>
        line.includes("retirar composição"),
      ).length;
      const msg = [
        removed
          ? removed + " composição(ões) de piso ou teto serão retiradas."
          : "",
        affected.length + " ambiente(s) com alterações diretas.",
        ...changes.slice(0, 8),
        changes.length > 8
          ? "E outras " + (changes.length - 8) + " alterações."
          : "",
        extra.length
          ? extra.length + " ambiente(s) com novas pendências geométricas."
          : "",
        "Aplicar como uma única operação?",
      ]
        .filter(Boolean)
        .join("\n");
      if (!confirm(msg)) return false;
      return commit(next);
    },
    true,
  );
  const $ = (s) => dlg.querySelector(s);
  $("button#energy").onclick = () => energy();
  const form = $("form");
  function counter() {
    $("#counter").textContent =
      marked.size +
      (marked.size === 1 ? " marcado" : " marcados") +
      " · " +
      list.length +
      (list.length === 1 ? " visível" : " visíveis");
    $(".main").disabled = !marked.size;
    $(".main").textContent = !$("#batch").hidden
      ? "Conferir e aplicar"
      : "Editar em lote (" + marked.size + ")";
  }
  let list = [];
  function draw() {
    const v = Object.fromEntries(new FormData(form)),
      query = v.query.toLocaleLowerCase("pt-BR");
    list = rows.filter(
      ({ r, k, n, items }) =>
        (v.level === "Todos" || v.level === "P" + k) &&
        (v.kind === "Todas as salas" ||
          items.some(
            (t) => v.kind === "Com pendências" || t.kind === v.kind,
          )) &&
        (r.nome + " " + kindOf(r) + " " + zone(r, k, n))
          .toLocaleLowerCase("pt-BR")
          .includes(query),
    );
    $("#checks").innerHTML =
      list
        .map(({ r, k, n, items, near, up, down }, index) => {
          const key = id(k, n);
          return (
            '<article><div class="review-head"><label class="tick"><input type="checkbox" data-select="' +
            index +
            '" ' +
            (marked.has(key) ? "checked" : "") +
            (r.protegido ? " disabled" : "") +
            ">" +
            esc(r.nome) +
            (r.protegido ? " · protegido" : "") +
            '</label><button type="button" data-go="' +
            index +
            '">Abrir ↗</button></div><small>' +
            key +
            " · " +
            fmt(area(r)) +
            " m² · " +
            fmt(r.altura) +
            " m · " +
            esc(kindOf(r)) +
            " · " +
            esc(zone(r, k, n)) +
            "</small>" +
            '<div class="compare">' +
            esc(down.linked ? fmt(down.linked) + " m² sobre laje" : r.piso) +
            " / " +
            esc(up.linked ? fmt(up.linked) + " m² sob laje" : r.topo) +
            "</div>" +
            (items.length
              ? "<details " +
                (v.kind !== "Todas as salas" ? "open" : "") +
                "><summary>" +
                items.length +
                " pendências · " +
                esc(items[0].kind) +
                "</summary>" +
                items
                  .map(
                    (t) => "<p>" + esc(t.kind) + " · " + esc(t.text) + "</p>",
                  )
                  .join("") +
                "</details>"
              : "<small>Sem alertas detectados</small>") +
            near
              .map(
                (g, h) =>
                  '<button type="button" data-snap="' +
                  index +
                  "," +
                  h +
                  '">Encaixar com nº ' +
                  ((n === g.a ? g.b : g.a) + 1) +
                  '</button><button type="button" data-gap="' +
                  index +
                  "," +
                  h +
                  '">' +
                  (g.intentional
                    ? "Reabrir folga intencional"
                    : "Manter folga") +
                  " · " +
                  fmt(Math.abs(g.delta) * 100) +
                  " cm</button>",
              )
              .join("") +
            "</article>"
          );
        })
        .join("") || "<p>Sem ambientes neste filtro.</p>";
    counter();
  }
  let scroll = 0;
  function switchMode(editing) {
    const body = $(".formbody");
    if (editing) scroll = body.scrollTop;
    $("#selection").hidden = editing;
    $("#batch").hidden = !editing;
    $(".sheet-title h2").textContent = editing
      ? "Ações em lote"
      : "Revisão do projeto";
    $(".backbtn").textContent = editing ? "Seleção" : "Voltar";
    $("#selectionSummary").textContent =
      marked.size +
      (marked.size === 1 ? " ambiente marcado" : " ambientes marcados") +
      " · " +
      (marked.size - list.filter((a) => marked.has(id(a.k, a.n))).length) +
      " fora do filtro atual. Ambientes protegidos ficam de fora.";
    $("[role=alert]").textContent = "";
    form.noValidate = !editing;
    body.scrollTop = editing ? 0 : scroll;
    counter();
  }
  form.noValidate = true;
  $(".backbtn").onclick = () =>
    $("#batch").hidden ? dlg.close() : switchMode(false);
  dlg.oncancel = (e) => {
    if (!$("#batch").hidden) {
      e.preventDefault();
      switchMode(false);
    }
  };
  for (const key of ["level", "kind", "query"])
    form.elements[key].oninput = draw;
  $("#all").onclick = () => {
    for (const a of list) if (!a.r.protegido) marked.add(id(a.k, a.n));
    draw();
  };
  $("#clear").onclick = () => {
    marked.clear();
    draw();
  };
  $("#checks").onchange = (e) => {
    const a = list[e.target.dataset.select];
    if (a) {
      const key = id(a.k, a.n);
      e.target.checked ? marked.add(key) : marked.delete(key);
      counter();
    }
  };
  $("#checks").onclick = (e) => {
    const { go, snap, gap } = e.target.dataset;
    if (gap != null) {
      const [i, j] = gap.split(","),
        a = list[i],
        g = a.near[j],
        next = structuredClone(levels),
        owner = next[a.k][g.a];
      const keys = new Set(owner.folgas || []);
      if (g.intentional) keys.delete(g.key);
      else keys.add(g.key);
      owner.folgas = [...keys];
      if (commit(next) !== false) dlg.close();
    }
    if (go != null) {
      const a = list[go];
      dlg.close();
      locate(a.k, a.n);
    }
    if (snap != null) {
      const [i, j] = snap.split(","),
        a = list[i],
        g = a.near[j],
        next = structuredClone(levels),
        rs = next[a.k],
        r = rs[a.n];
      r[g.axis] = rnd(r[g.axis] + (a.n === g.a ? g.delta : -g.delta));
      if (rs.some((b) => r !== b && projection(b, r) > 0)) {
        alert("O encaixe causaria uma sobreposição. Revise a planta.");
        return;
      }
      sync(rs);
      if (
        confirm(
          "Deslocar " +
            r.nome +
            " em " +
            fmt(Math.abs(g.delta) * 100) +
            " cm e recalcular os vínculos?",
        ) &&
        commit(next, a.n, a.k) !== false
      )
        dlg.close();
    }
  };
  draw();
}
