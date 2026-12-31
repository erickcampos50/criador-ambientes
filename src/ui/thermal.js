import { wallExamples, wallData } from "../domain/constructions.js";
import { mountCatalog } from "./catalog.js";
import {
  layer,
  start,
  result,
  origins,
  validThermal,
} from "../domain/thermal.js";
const $ = (id) => document.getElementById(id),
  esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;");
const fmt = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
export function summary(d, A) {
  let r = result(d, A);
  return (
    esc(d.origem) +
    (d.origem === "Exemplo" &&
    typeof d.modeloBase === "string" &&
    Object.hasOwn(wallExamples, d.modeloBase)
      ? " · " + esc(d.modeloBase)
      : "") +
    " · U " +
    fmt(r.U) +
    " W/(m²·K) · UA " +
    fmt(r.UA) +
    " W/K" +
    (d.modelo === "Vidro" ? " · SHGC " + fmt(d.SHGC) : "")
  );
}
export function thermal(tipo, A, prior, save) {
  let dlg = document.createElement("dialog");
  document.body.append(dlg);
  dlg.style.cssText = "width:min(96vw,570px);padding:0;max-height:93dvh";
  dlg.innerHTML =
    '<form id="tf"><div style="padding:18px" id="bodyT"></div><footer style="position:sticky;bottom:0;background:#eff7f5;padding:10px 16px;border-top:1px solid #bedad3"><div id="resT" style="font-size:13px"></div><div class="row" style="margin-bottom:0"><button type="button" id="cancelT">Cancelar</button><button class="main">Aplicar</button></div></footer></form>';
  dlg.onclose = () => dlg.remove();
  let d = structuredClone(prior || start(tipo)),
    form = $("tf");
  $("cancelT").onclick = () => dlg.close();
  const expanded = new WeakSet();
  const caption = (l, n) => {
    const value = l.modo === "Maciça" ? l.mm : l.R;
    const measure = !Number.isFinite(value)
      ? "conferir"
      : l.modo === "Maciça"
        ? fmt(value) + " mm"
        : "R " + fmt(value) + " m²·K/W";
    return n + 1 + " · " + (l.nome || "Material") + " · " + measure;
  };
  form.addEventListener(
    "invalid",
    (e) => {
      for (
        let parent = e.target.parentElement;
        parent !== form;
        parent = parent.parentElement
      )
        if (parent.tagName === "DETAILS") parent.open = true;
    },
    true,
  );
  function update() {
    if (!form.checkValidity()) {
      $("resT").textContent = "Confira os campos indicados.";
      return;
    }
    let r = result(d, A);
    $("resT").innerHTML =
      "<b>" +
      summary(d, A) +
      "</b>" +
      (r.R
        ? "<br>R total " +
          fmt(r.R) +
          " m²·K/W · C " +
          fmt(r.C) +
          " kJ/(m²·K)" +
          (r.incomplete ? " (parcial)" : "")
        : "");
  }
  function draw() {
    let fields = [],
      acts = [];
    function f(obj, k, t, low = 0, high = 1e7) {
      let id = fields.push([obj, k]) - 1;
      let content = Array.isArray(low)
        ? '<select data-id="' +
          id +
          '">' +
          low
            .map(
              (v) =>
                "<option " +
                (obj[k] === v ? "selected" : "") +
                ">" +
                v +
                "</option>",
            )
            .join("") +
          "</select>"
        : '<input data-id="' +
          id +
          '" ' +
          (low === null
            ? 'maxlength="130"'
            : 'required type="number" inputmode="decimal" step="any" min="' +
              low +
              '" max="' +
              high +
              '"') +
          ' value="' +
          esc(obj[k]) +
          '">';
      return "<label>" + t + content + "</label>";
    }
    const F = (...args) => f(d, ...args),
      row = (v) => '<div class="row">' + v + "</div>",
      act = (t, cb) =>
        '<button type="button" data-do="' +
        (acts.push(cb) - 1) +
        '">' +
        t +
        "</button>";
    let s =
      "<h2>" +
      tipo +
      " · " +
      fmt(A) +
      " m²</h2><p>Propriedades térmicas · unidades SI. Os valores iniciais são ilustrativos. Confira cada campo antes de usar.</p>";
    if (tipo === "Parede") {
      s +=
        '<details class="catalog"><summary>Modelos de parede</summary><p>Escolha uma composição de exemplo. A parede só muda ao tocar em Aplicar.</p><div class="row roof-choices">' +
        Object.keys(wallExamples)
          .map((name) =>
            act(name, () => {
              d = wallData(name);
            }),
          )
          .join("") +
        "</div></details>";
    }
    s += '<div id="composition"></div>';
    if (tipo === "Piso" || tipo === "Cobertura")
      s +=
        "<p>Área em projeção horizontal. Revise os filmes e a sequência das camadas. O modelo não simula o solo nem a ventilação do entreforro.</p>";
    s +=
      F("origem", "Origem dos dados", origins) +
      row(F("fonte", "Referência, produto ou observações", null));
    if (tipo !== "Janela")
      s += F(
        "modelo",
        "Caracterização",
        tipo === "Porta"
          ? ["Camadas", "U global", "Vidro"]
          : ["Camadas", "U global"],
      );
    if (d.modelo === "Camadas") {
      s +=
        "<h3>Do lado externo para o interno</h3><p>Condução unidimensional em série. Para material vazado, use propriedades equivalentes. C soma a capacidade por área das camadas com massa.</p>";
      d.camadas.forEach((l, n) => {
        const L = (...args) => f(l, ...args);
        s +=
          '<details class="hint layer" data-layer="' +
          n +
          '" ' +
          (expanded.has(l) || d.camadas.length === 1 ? "open" : "") +
          "><summary>" +
          esc(caption(l, n)) +
          '</summary><div data-library="' +
          n +
          '"></div>' +
          row(
            L("nome", "Material", null) +
              L("modo", "Tipo", ["Maciça", "Só resistência"]),
          ) +
          (l.modo === "Maciça"
            ? row(
                L("mm", "Espessura (mm)", 0.001) + L("k", "λ (W/m·K)", 0.00001),
              ) +
              row(L("rho", "ρ (kg/m³)", 0.001) + L("cp", "cₚ (J/kg·K)", 0.001))
            : row(L("R", "R da camada (m²·K/W)", 0.00001))) +
          "<details><summary>Superfície e radiação</summary>" +
          row(
            L("solar", "α solar", 0, 1) +
              L("termica", "ε térmica", 0, 1) +
              L("visivel", "α visível", 0, 1),
          ) +
          L("rugosidade", "Rugosidade", [
            "VeryRough",
            "Rough",
            "MediumRough",
            "MediumSmooth",
            "Smooth",
            "VerySmooth",
          ]) +
          "<p>As propriedades das faces expostas são as relevantes para o balanço superficial.</p></details>" +
          row(
            (n
              ? act("↑", () =>
                  d.camadas.splice(n - 1, 0, d.camadas.splice(n, 1)[0]),
                )
              : "") +
              (n < d.camadas.length - 1
                ? act("↓", () =>
                    d.camadas.splice(n + 1, 0, d.camadas.splice(n, 1)[0]),
                  )
                : "") +
              (d.camadas.length > 1
                ? act("Retirar", () => d.camadas.splice(n, 1))
                : ""),
          ) +
          "</details>";
      });
      s +=
        row(
          act("+ Camada", () => {
            const l = layer();
            d.camadas.push(l);
            expanded.add(l);
          }),
        ) +
        "<h3>Resistências superficiais (m²·K/W)</h3>" +
        row(F("Rse", "Externa") + F("Rsi", "Interna")) +
        "<p>Incluídas no U de referência. Ajuste conforme exposição. Não representam coeficientes dinâmicos de convecção.</p>";
    } else {
      s += row(F("U", "U com filmes superficiais (W/m²·K)", 0.001, 100));
      if (d.modelo === "Vidro")
        s +=
          F("escopo", "Dados referentes a", [
            "Conjunto com caixilho",
            "Apenas vidro",
          ]) +
          row(
            F("SHGC", "Fator solar SHGC", 0.001, 1) +
              F("TV", "Transm. visível", 0, 1),
          ) +
          "<p>UA usa a área do vão inteiro. Com dados apenas do vidro, o efeito do caixilho fica fora da estimativa.</p>";
    }
    s +=
      "<p>UA é a condutância em regime permanente. Não inclui infiltração, abertura de portas ou ganhos solares.</p>";
    $("bodyT").innerHTML = s;
    mountCatalog(
      $("composition"),
      "Composição",
      tipo,
      () => d,
      (v) => {
        d = v;
        draw();
      },
    );
    form.querySelectorAll("[data-library]").forEach((el) => {
      const index = +el.dataset.library;
      const group = el.parentElement;
      const material = d.camadas[index];
      group.ontoggle = () =>
        group.open ? expanded.add(material) : expanded.delete(material);
      mountCatalog(
        el,
        "Material",
        tipo,
        () => d.camadas[index],
        (v) => {
          expanded.add(v);
          d.camadas[index] = v;
          draw();
        },
      );
    });
    form.querySelectorAll("[data-id]").forEach((el) => {
      let [obj, k] = fields[el.dataset.id];
      el.oninput = () => {
        obj[k] = el.type === "number" ? el.valueAsNumber : el.value;
        const group = el.closest("[data-layer]");
        if (group)
          group.firstElementChild.textContent = caption(
            obj,
            +group.dataset.layer,
          );
        update();
      };
      if (el.tagName === "SELECT")
        el.onchange = () => {
          obj[k] = el.value;
          draw();
        };
    });
    form.querySelectorAll("[data-do]").forEach(
      (el) =>
        (el.onclick = () => {
          acts[el.dataset.do]();
          draw();
        }),
    );
    update();
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (d.origem !== "Exemplo" && !d.fonte.trim()) {
      alert("Registre a origem ou hipótese nas observações.");
      return;
    }
    if (!validThermal(d, tipo)) {
      alert("Confira também os campos das outras opções de caracterização.");
      return;
    }
    save(d);
    dlg.close();
  };
  draw();
  dlg.showModal();
}
