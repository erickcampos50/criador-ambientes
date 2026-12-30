import {
  sources,
  trust,
  uses,
  blankUse,
  fields,
  validMeta,
  zone,
  zonesReport,
  surface,
} from "../domain/review.js";
import { names } from "../domain/footprint.js";
import { valid, space, rnd } from "../domain/room.js";
import { openingTypes, porous } from "../domain/openings.js";
import { bases, contact, roofs } from "../domain/project.js";
import { wallExamples, wallData } from "../domain/constructions.js";
import { prepareEdit } from "../domain/shared.js";
export const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
export const fmt = (v) => rnd(v).toLocaleString("pt-BR");
export function select(key, title, options, val) {
  return (
    "<label>" +
    esc(title) +
    '<select name="' +
    key +
    '">' +
    options
      .map(
        (x) =>
          "<option " +
          (x === val ? "selected" : "") +
          ">" +
          esc(x) +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
export function input(key, title, val, min, max, step = "any") {
  return (
    "<label>" +
    esc(title) +
    '<input name="' +
    key +
    '" ' +
    (min == null
      ? 'maxlength="120"'
      : 'type="number" inputmode="decimal" min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        step +
        '"') +
    ' value="' +
    esc(val) +
    '"></label>'
  );
}
export const group = (items) =>
  '<div class="pairs">' + items.join("") + "</div>";
export function sheet(title, body, action, submit, wide = false) {
  const dlg = document.createElement("dialog");
  dlg.className = "sheet" + (wide ? " wide" : "");
  dlg.innerHTML =
    '<form><div class="sheet-title"><h2>' +
    title +
    '</h2><button type="button" aria-label="Fechar">×</button></div><section class="formbody">' +
    body +
    '</section><footer><span role="alert"></span><div class="row"><button type="button" class="backbtn">Voltar</button>' +
    (action ? '<button class="main">' + action + "</button>" : "") +
    "</div></footer></form>";
  document.body.append(dlg);
  dlg.onclose = () => dlg.remove();
  dlg
    .querySelectorAll(".sheet-title button,.backbtn")
    .forEach((b) => (b.onclick = () => dlg.close()));
  const form = dlg.querySelector("form");
  form.onsubmit = (e) => {
    e.preventDefault();
    const msg = form.querySelector("[role=alert]");
    msg.textContent = "";
    try {
      if (
        submit &&
        submit(Object.fromEntries(new FormData(form)), dlg) !== false
      )
        dlg.close();
    } catch (e) {
      msg.textContent = e.message;
    }
  };
  dlg.showModal();
  return dlg;
}
export const number = (v) => (v === "" ? null : Number(v));
export function usePanel({ levels, floor: k, active: n }, commit) {
  const r = levels[k][n],
    u = r.uso || blankUse();
  const z = zonesReport(levels).find((a) => a.zona === zone(r, k, n));
  const list = [
    ...new Set(
      levels
        .flat()
        .map((a) => a.uso?.zona)
        .filter(Boolean),
    ),
  ];
  const body =
    "<p>" +
    esc(r.nome) +
    " · Ambientes com a mesma zona compartilham o controle térmico. Deixe a zona em branco para manter uma zona individual.</p>" +
    group([
      input("zona", "Zona térmica", u.zona).replace(
        "<input",
        '<input list="zones"',
      ),
      select("estado", "Climatização", uses, u.estado),
    ]) +
    '<datalist id="zones">' +
    list.map((name) => '<option value="' + esc(name) + '"></option>').join("") +
    "</datalist><h3>Ocupação e operação</h3><p>Informe potências totais simultâneas. Campo vazio significa desconhecido. Registre zero quando não houver contribuição. Use horas inteiras de 0 a 24 no mesmo dia.</p>" +
    group(
      Object.entries(fields).map(([key, [label, min, max]]) =>
        input(
          key,
          label,
          u[key],
          min,
          max,
          ["inicio", "fim", "pessoas"].includes(key) ? 1 : "any",
        ),
      ),
    ) +
    input("notas", "Equipamentos, capelas e premissas", u.notas) +
    group([
      select("origem", "Fonte do perfil", sources, u.origem),
      select("confianca", "Confiança no uso", trust, u.confianca),
    ]) +
    '<div class="summary">Zona atual · ' +
    esc(z.zona) +
    " · " +
    fmt(z.area) +
    " m² · " +
    z.ambientes.length +
    " ambiente(s)<br>" +
    z.aberturas
      .map(
        (o) =>
          esc(o.tipo) +
          " → " +
          esc(o.destino) +
          " · " +
          fmt(o.areaLivre) +
          " m²",
      )
      .join("<br>") +
    "</div>";
  sheet("Uso e zona", body, "Aplicar", (v) => {
    const uso = { ...v, zona: v.zona.trim() };
    for (const key of Object.keys(fields)) uso[key] = number(v[key]);
    if (!validMeta({ ...r, uso }))
      throw Error(
        "Confira o perfil. O horário final deve ser maior que o inicial.",
      );
    const next = structuredClone(levels);
    next[k][n].uso = uso;
    return commit(next);
  });
}
export function survey({ levels, floor: k, active: n }, commit) {
  const r = levels[k][n],
    source = r.fontes || {},
    faces = names(r),
    dims = {
      largura: "Largura (m)",
      profundidade: "Profundidade (m)",
      altura: "Pé-direito (m)",
      azimute: "Azimute geral (°)",
      ...(r.forma
        ? {
            base: "Faixa frontal (m)",
            alaE: "Ala esq. (m)",
            ...(r.forma === "U" ? { alaD: "Ala dir. (m)" } : {}),
          }
        : {}),
    };
  const linked =
    surface(levels, k, n, true).linked + surface(levels, k, n, false).linked;
  const body =
    "<p>Uma única gravação para a sala. O azimute orienta o prédio inteiro.</p>" +
    (linked
      ? '<p class="attention">Piso e cobertura aplicam-se somente à área sem laje vinculada. Confira as áreas na Ficha.</p>'
      : "") +
    input("nome", "Ambiente", r.nome) +
    group(
      Object.entries(dims).map(([key, label]) =>
        input(
          key,
          label,
          r[key],
          key === "azimute"
            ? 0
            : key === "altura"
              ? 2.4
              : ["largura", "profundidade"].includes(key)
                ? 1
                : 0.3,
          key === "azimute" ? 359.99 : key === "altura" ? 8 : 60,
        ),
      ),
    ) +
    group([
      select("piso", "Piso", bases, r.piso),
      select("topo", "Cobertura", roofs, r.topo),
    ]) +
    "<h3>O que há do outro lado</h3>" +
    group(
      faces.map((name, i) =>
        select("wall" + i, name, contact, r.paredes[i].contato),
      ),
    ) +
    select(
      "material",
      "Modelo para paredes sem composição",
      ["Manter", ...Object.keys(wallExamples)],
      "Manter",
    ) +
    '<h3>Vãos</h3><div class="row">' +
    select("face", "Parede", faces, faces[0]) +
    select("tipo", "Elemento", Object.keys(openingTypes), "Janela") +
    '<button type="button" class="plus-open">Adicionar</button></div><div class="apertures"></div>' +
    "<h3>Registro da vistoria</h3>" +
    group([
      select("todas", "Fonte das dimensões", ["Por campo", ...sources]),
      select("confianca", "Confiança nas medidas", trust, r.confianca),
    ]) +
    "<details><summary>Origem de cada parâmetro</summary>" +
    group(
      Object.entries({ ...dims, piso: "Piso", topo: "Cobertura" }).map(
        ([key, label]) => select("src" + key, label, sources, source[key]),
      ),
    ) +
    "</details>" +
    input("observacao", "Referência, hipótese ou dúvida", r.observacao) +
    '<label class="tick"><input type="checkbox" name="protegido" ' +
    (r.protegido ? "checked" : "") +
    ">Preservar este ambiente nas ações em lote</label>";
  let index = 0;
  const dlg = sheet("Vistoria rápida", body, "Salvar vistoria", (v) => {
    const next = structuredClone(levels),
      rs = next[k],
      copy = structuredClone(r);
    copy.nome = v.nome.trim() || r.nome;
    copy.fontes = {};
    copy.confianca = v.confianca;
    copy.observacao = v.observacao;
    copy.protegido = !!v.protegido;
    for (const key of Object.keys(dims)) {
      if (!v[key]) throw Error("Preencha " + dims[key]);
      copy[key] = rnd(+v[key]);
    }
    for (const key of [...Object.keys(dims), "topo", "piso"])
      copy.fontes[key] =
        v.todas === "Por campo" || ["topo", "piso"].includes(key)
          ? v["src" + key]
          : v.todas;
    if (v.todas === "Por campo")
      for (const key of Object.keys(copy.fontes)) {
        if (
          (key === "piso" || key === "topo" ? v[key] : copy[key]) !== r[key] &&
          copy.fontes[key] === source[key] &&
          !dlg.querySelector('[name="src' + key + '"]').dataset.chosen
        )
          copy.fontes[key] = "A confirmar";
      }
    if (v.topo !== r.topo && r.tetoTermico) {
      if (!confirm("Remover a composição anterior ao trocar a cobertura?"))
        return false;
      delete copy.tetoTermico;
    }
    copy.topo = v.topo;
    copy.piso = v.piso;
    copy.paredes.forEach((p, i) => {
      p.contato = v["wall" + i];
      if (
        v.material !== "Manter" &&
        !p.termica &&
        !p.trechos?.some((t) => t.termica)
      )
        p.termica = wallData(v.material);
      p.aberturas = [];
    });
    readOpenings(copy);
    if (!valid(copy) || !validMeta(copy))
      throw Error(
        "Confira o contorno e as folgas dos vãos. Deixe ao menos 5 cm entre eles.",
      );
    for (const [f] of copy.paredes.entries()) prepareEdit(rs, n, f, copy);
    rs[n] = copy;
    if (copy.azimute !== r.azimute)
      for (const a of next.flat())
        if (a !== copy) {
          a.azimute = copy.azimute;
          a.fontes = { ...a.fontes, azimute: copy.fontes.azimute };
        }
    return commit(next, n);
  });
  dlg
    .querySelectorAll("[name^=src]")
    .forEach((el) => (el.onchange = () => (el.dataset.chosen = "yes")));
  const container = dlg.querySelector(".apertures");
  function readOpenings(target) {
    for (const line of container.children) {
      const o = structuredClone(line.original);
      for (const el of line.querySelectorAll("input,select")) {
        if (!el.value) throw Error("Preencha todos os dados da abertura.");
        o[el.dataset.key] = el.type === "number" ? rnd(+el.value) : el.value;
      }
      if (
        line.original.fonteMedida &&
        !line.dataset.chosen &&
        ["x", "peitoril", "largura", "altura"].some(
          (key) => line.original[key] !== o[key],
        )
      )
        o.fonteMedida = "A confirmar";
      if (!line.original.fonteMedida && o.fonteMedida === "A confirmar")
        delete o.fonteMedida;
      target.paredes[line.face].aberturas.push(o);
    }
  }
  function append(f, o) {
    const div = document.createElement("details");
    div.original = o;
    div.face = f;
    const key = "o" + index++ + "-";
    div.innerHTML =
      "<summary>" +
      faces[f] +
      " · " +
      o.tipo +
      " · " +
      fmt(o.largura) +
      " × " +
      fmt(o.altura) +
      " m" +
      (o.espelho ? " · vínculo" : "") +
      "</summary>" +
      group([
        input(key + "largura", "Largura", o.largura, 0.2, 60),
        input(key + "altura", "Altura", o.altura, 0.2, 8),
        input(key + "x", "Da esquerda", o.x, 0, 60),
        ...(o.tipo === "Porta"
          ? []
          : [input(key + "peitoril", "Base", o.peitoril, 0, 8)]),
        ...(porous(o)
          ? [input(key + "livrePct", "Livre (%)", o.livrePct, 0.01, 100)]
          : []),
        select(
          key + "fonteMedida",
          "Fonte das medidas",
          sources,
          o.fonteMedida,
        ),
      ]) +
      '<button type="button" class="danger">Retirar vão</button>';
    for (const el of div.querySelectorAll("input,select"))
      el.dataset.key = el.name.slice(key.length);
    div.querySelector("select").onchange = () => (div.dataset.chosen = "yes");
    div.querySelector("button").onclick = () => div.remove();
    container.append(div);
    return div;
  }
  r.paredes.forEach((p, f) => p.aberturas.forEach((o) => append(f, o)));
  dlg.querySelector(".plus-open").onclick = () => {
    try {
      const v = Object.fromEntries(new FormData(dlg.querySelector("form")));
      const copy = structuredClone(r);
      copy.paredes.forEach((p) => (p.aberturas = []));
      for (const key of Object.keys(dims)) copy[key] = +v[key];
      readOpenings(copy);
      if (!valid(copy)) throw Error("Confira dimensões e aberturas.");
      const f = faces.indexOf(v.face),
        o = space(copy, f, v.tipo);
      if (!o) throw Error("Sem espaço para o vão. Confira as medidas.");
      const card = append(f, { ...o, fonteMedida: "Sugestão" });
      dlg.querySelector("[role=alert]").textContent = "";
      card.open = true;
      card.scrollIntoView({ block: "nearest" });
    } catch (e) {
      dlg.querySelector("[role=alert]").textContent = e.message;
    }
  };
}
