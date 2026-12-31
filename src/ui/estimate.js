import { sheet, esc, fmt, group, input, select } from "./survey.js";
import { climate } from "../domain/energy.js";
import { estimate } from "../domain/estimate.js";
import { blankUse, fields, validMeta } from "../domain/review.js";
import { kindOf, resolveUse, exposures } from "../domain/defaults.js";

const kw = (v) => (v / 1000).toFixed(2).replace(".", ",") + " kW";
const btu = (v) => fmt(Math.round((v * 3.412142) / 100) * 100) + " BTU/h";
const number = (x) => (x === "" ? null : Number(x));
export function estimatePanel(state, { store, go }) {
  const { levels, floor: k, active: n } = state,
    r = levels[k][n],
    c = { ...climate, ...state.clima };
  const keys = ["pessoas", "temperatura", "luz", "equip", "ar", "umidade"];
  const controls = keys.map((key) =>
    input(
      key,
      fields[key][0],
      r.uso?.[key],
      fields[key][1],
      fields[key][2],
      key === "pessoas" ? 1 : "any",
    ),
  );
  const exposure = r.paredes.some((p) => p.contato === "A confirmar")
    ? select(
        "exposicao",
        "Paredes sem condição definida",
        exposures,
        r.exposicao || exposures[0],
      ) +
      "<p>As partes internas são consideradas sem troca. As condições já definidas prevalecem.</p>"
    : "";
  const body =
    '<div class="calcTitle">' +
    esc(r.nome) +
    " · " +
    esc(kindOf(r)) +
    " · P" +
    k +
    "</div>" +
    '<div class="resultBox" aria-live="polite"></div>' +
    '<div class="scenarios"><button type="button" data-sun="0">Sem sol</button><button type="button" data-sun="1">Com sol</button></div>' +
    '<div id="conditionsText"></div><div id="important"></div>' +
    '<details id="adjust"><summary>Ajustar exposição, uso e clima</summary>' +
    exposure +
    "<p>Em cinza, sugestões recalculadas. Apague o valor para voltar ao padrão. Zero é um valor informado.</p>" +
    group(controls) +
    "<h3>Condições do projeto</h3>" +
    group([
      input("dry", "Bulbo seco (°C)", c.dry, -20, 60),
      input("wet", "Bulbo úmido (°C)", c.wet, -25, 50),
    ]) +
    '<button type="button" id="keepCalc" class="item sel">Salvar ajustes no projeto</button></details>' +
    '<details><summary>De onde vem o ganho de calor?</summary><div id="parts"></div></details>' +
    '<details><summary>Hipóteses e materiais</summary><div id="assumptions"></div><h3>Radiação do cenário com sol</h3>' +
    group([
      input("wall", "Fachada (W/m²)", 400, 0, 1500),
      input("roof", "Cobertura (W/m²)", 800, 0, 1500),
    ]) +
    "<p>Radiação apenas para esta comparação. Considera a orientação de fachada com maior ganho e o teto exposto. Não estima a posição real do sol ou o efeito das proteções.</p></details>" +
    '<p class="calcNote">Triagem de um ambiente em regime permanente, com ganhos simultâneos positivos. Sem inércia, infiltração ou margem de segurança. Não seleciona equipamento.</p>';
  const dlg = sheet("Estimativa rápida", body, "EnergyPlus ↗", () => {
    leave("energy");
    return false;
  });
  const $ = (s) => dlg.querySelector(s),
    form = $("form"),
    msg = $("[role=alert]");
  dlg.classList.add("calculator");
  $(".backbtn").textContent = "Fechar";
  const live = document.createElement("div");
  live.className = "liveEstimate";
  $("footer").prepend(live);
  $("#adjust").ontoggle = () => {
    live.hidden = !$("#adjust").open;
  };
  live.hidden = true;
  let sunny = false,
    dirty = false;
  const draft = () => {
    const data = new FormData(form),
      next = structuredClone(state),
      room = next.levels[k][n],
      u = { ...blankUse(), ...r.uso };
    for (const key of keys) u[key] = number(data.get(key));
    if (data.has("exposicao") && data.get("exposicao") !== exposures[0])
      room.exposicao = data.get("exposicao");
    else delete room.exposicao;
    room.uso = u;
    if (!validMeta(room))
      throw Error("Confira valores, pessoas inteiras e horários.");
    next.clima = {
      ...c,
      dry: number(data.get("dry")),
      wet: number(data.get("wet")),
    };
    return next;
  };
  function leave(action) {
    if (dirty && !confirm("Descartar ajustes não salvos e abrir outra tela?"))
      return;
    dlg.close();
    go(action);
  }
  function run() {
    msg.textContent = "";
    live.textContent = "";
    $("#parts").replaceChildren();
    $("#assumptions").replaceChildren();
    $("#important").replaceChildren();
    $("#conditionsText").replaceChildren();
    dlg.querySelectorAll("[data-sun]").forEach((b) => {
      b.setAttribute("aria-pressed", String(Boolean(+b.dataset.sun) === sunny));
    });
    try {
      const next = draft(),
        d = next.clima,
        room = next.levels[k][n];
      for (const key of keys) {
        const alt = { ...room, uso: { ...room.uso, [key]: null } };
        const val = resolveUse(alt, d).u[key];
        form.elements[key].placeholder = val == null ? "Informar" : fmt(val);
      }
      const a = estimate(next, {
        wall: number(form.elements.wall.value),
        roof: number(form.elements.roof.value),
      });
      const { u, fallback } = a.meta;
      if (a.blockers.length) {
        $(".resultBox").innerHTML = "<b>É preciso conferir este ambiente</b>";
        $("#important").innerHTML =
          a.blockers.map((s) => "<p>" + esc(s) + "</p>").join("") +
          '<div class="row"><button type="button" data-goto="usage">Uso e zona</button><button type="button" data-goto="review">Revisão</button></div>';
        return;
      }
      const v = sunny ? a.total : a.base;
      const partial = a.warnings.some((w) => w.startsWith("Parcial"));
      live.textContent =
        (partial ? "Parcial · " : sunny ? "Com sol · " : "Sem sol · ") +
        kw(v) +
        " · ≈ " +
        btu(v);
      $(".resultBox").innerHTML =
        "<small>" +
        (partial ? "Ganho parcial" : "Ganho térmico estimado") +
        "</small><div><strong>" +
        kw(v) +
        "</strong><b>≈ " +
        btu(v) +
        "</b></div><small>" +
        fmt(Math.round(v / a.area)) +
        " W/m² · " +
        fmt(a.area) +
        " m² · " +
        (sunny ? "com sol de exemplo" : "sem radiação solar") +
        "</small>";
      $("#conditionsText").innerHTML =
        "<p>" +
        u.pessoas +
        " pessoa" +
        (u.pessoas === 1 ? "" : "s") +
        " · " +
        fmt(d.dry) +
        " °C fora · " +
        fmt(u.temperatura) +
        " °C dentro<br>Ar externo " +
        fmt(u.ar) +
        " m³/h · " +
        (d.dry === climate.dry && d.wet === climate.wet
          ? "Clima ilustrativo"
          : "Clima do cenário") +
        "</p>";
      const priority =
        a.warnings.find((s) => s.startsWith("Parcial")) ||
        [
          a.warnings[0],
          a.warnings.find((s) => s.startsWith("Teto") && s !== a.warnings[0]),
        ]
          .filter(Boolean)
          .join(" ");
      $("#important").innerHTML = priority
        ? '<div class="flag">' + esc(priority) + "</div>"
        : "";
      const parts = Object.entries(a.parts).filter(
        ([label]) => sunny || !label.startsWith("Sol"),
      );
      $("#parts").innerHTML =
        parts
          .sort((a, b) => b[1] - a[1])
          .map(
            ([label, w]) =>
              '<div class="loadBar"><span>' +
              label +
              "</span><b>" +
              fmt(Math.round(w)) +
              ' W</b><i style="width:' +
              (v ? (100 * w) / v : 0) +
              '%"></i></div>',
          )
          .join("") +
        "<p>Sem sol " +
        kw(a.base) +
        " · Com sol " +
        kw(a.total) +
        "</p>";
      $("#assumptions").innerHTML =
        "<p>Ganho total por pessoa de " +
        fmt(u.atividade) +
        " W. Sem desconto por horários. Meta de umidade de " +
        fmt(u.umidade) +
        "%.</p>" +
        Object.entries(fields)
          .map(
            ([key, [title]]) =>
              '<div class="pairline"><span>' +
              title +
              "</span><b>" +
              fmt(u[key]) +
              (fallback.includes(key) ? " · padrão" : " · informado") +
              "</b></div>",
          )
          .join("") +
        "<p>" +
        a.warnings.map(esc).join("<br>") +
        "</p><p>Transmitâncias em W/(m²·K)<br>" +
        a.materials.map(esc).join("<br>") +
        "</p>";
    } catch (e) {
      $(".resultBox").textContent = e.message;
    }
  }
  $("#important").onclick = (e) => {
    if (e.target.dataset.goto) leave(e.target.dataset.goto);
  };
  dlg.querySelectorAll("[data-sun]").forEach(
    (b) =>
      (b.onclick = () => {
        sunny = !!+b.dataset.sun;
        run();
      }),
  );
  form.oninput = (e) => {
    if (e.target.closest("#adjust")) dirty = true;
    run();
  };
  $("#keepCalc").onclick = () => {
    try {
      const next = draft();
      estimate(next);
      if (!dirty) {
        msg.textContent = "Os valores ainda são os do projeto.";
        return;
      }
      if (next.clima.dry === c.dry && next.clima.wet === c.wet)
        next.clima = state.clima;
      const target = next.levels[k][n];
      if (
        keys.every(
          (key) => (target.uso[key] ?? null) === (r.uso?.[key] ?? null),
        )
      )
        target.uso = r.uso;
      else {
        target.uso.origem = "A confirmar";
        target.uso.confianca = "Pendente";
      }
      store(next);
      dlg.close();
    } catch (e) {
      msg.textContent = e.message;
    }
  };
  run();
}
