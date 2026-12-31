import { sheet, group, input, esc, fmt } from "./survey.js";
import {
  climate,
  specs,
  energyModel,
  readCooling,
  validClimate,
} from "../domain/energy.js";
export function energyPanel(state, store) {
  const controls = (keys) =>
    group(
      keys.map((key) => {
        const [label, min, max] = specs[key];
        return input(
          key,
          label,
          (state.clima || climate)[key],
          min,
          max,
          ["month", "day"].includes(key) ? 1 : "any",
        );
      }),
    );
  const body =
    "<p>Projeto inteiro · um dia de verão, céu claro. O clima inicial é ilustrativo. A simulação é executada no computador.</p>" +
    controls(["dry", "wet", "target", "ground"]) +
    "<details><summary>Local, data e condições avançadas</summary>" +
    controls([
      "lat",
      "lon",
      "utc",
      "alt",
      "day",
      "month",
      "range",
      "wind",
      "activity",
    ]) +
    '<label class="tick"><input type="checkbox" name="customActivity" ' +
    (state.clima?.customActivity ||
    (state.clima?.activity !== undefined && state.clima.activity !== 120)
      ? "checked"
      : "") +
    ">Usar esta atividade em todos os ambientes</label></details>" +
    '<button type="button" class="item" id="conditions">Guardar condições no projeto</button>' +
    '<div id="limitations"></div><label class="tick"><input type="checkbox" name="ack">Revisei as hipóteses para este ensaio</label>' +
    '<details id="csvSection"><summary>Executar e ler o resultado</summary><p>Baixe o modelo e execute no computador com EnergyPlus 25.1. Na pasta do arquivo, use</p><code>energyplus -d saida vao.epJSON</code><p>Verifique o eplusout.err e abra o arquivo eplusout.csv da pasta de saída.</p><label>Resultados do EnergyPlus<input id="resultCSV" type="file" accept=".csv"></label><div id="peaks"></div></details>';
  const dlg = sheet("EnergyPlus · 25.1", body, "Baixar epJSON", (v) => {
    const { run, c } = compute();
    if (!v.ack) throw Error("Confira as hipóteses e marque a confirmação.");
    store(c);
    const a = document.createElement("a");
    a.download = "vao.epJSON";
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(run.model, null, 2)], {
        type: "application/json",
      }),
    );
    a.click();
    dlg.querySelector("#csvSection").open = true;
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
    return false;
  });
  const form = dlg.querySelector("form"),
    message = dlg.querySelector("[role=alert]"),
    peaks = dlg.querySelector("#peaks");
  function compute(legacy = false) {
    const data = new FormData(form),
      c = Object.fromEntries(
        Object.keys(specs).map((key) => [
          key,
          data.get(key) === "" ? null : +data.get(key),
        ]),
      );
    if (data.has("customActivity")) c.customActivity = true;
    else c.activity = climate.activity;
    if (!validClimate(c))
      throw Error("Confira a data, os bulbos e os demais campos de clima.");
    const run = energyModel(state.levels, c, legacy);
    return { run, c };
  }
  function preview() {
    peaks.replaceChildren();
    form.elements.ack.checked = false;
    const box = dlg.querySelector("#limitations");
    try {
      const { run } = compute();
      box.innerHTML =
        "<h3>Hipóteses · " +
        run.token +
        '</h3><div class="attention">Céu limpo, vento norte, teto plano, sem infiltração automática. Não dimensiona equipamento.<ul>' +
        run.warnings.map((s) => "<li>" + esc(s) + "</li>").join("") +
        "</ul></div>" +
        "<details><summary>Valores usados por ambiente</summary>" +
        run.report
          .map(({ room, name, u, fallback, walls, internal }) => {
            const tag = (key) =>
              fmt(u[key]) + (fallback.includes(key) ? "*" : "");
            return (
              '<div class="summary">' +
              esc(room) +
              " · " +
              esc(name) +
              "<br>" +
              tag("pessoas") +
              " pessoas · " +
              tag("luz") +
              " W luz · " +
              tag("equip") +
              " W equip.<br>" +
              tag("ar") +
              " m³/h · " +
              tag("temperatura") +
              " °C · " +
              tag("umidade") +
              "% · " +
              tag("inicio") +
              "–" +
              tag("fim") +
              " h · " +
              u.atividade +
              " W/pessoa<br>" +
              esc(u.estado) +
              (walls.length + internal.length
                ? "<br>Faces presumidas · " +
                  walls.length +
                  " externas, " +
                  internal.length +
                  " internas"
                : "") +
              "</div>"
            );
          })
          .join("") +
        "<p>* Padrão calculado. Os demais valores foram informados.</p></details>";
      message.textContent = "";
    } catch (e) {
      box.replaceChildren();
      message.textContent = e.message;
    }
  }
  form.elements.activity.oninput = () => {
    form.elements.customActivity.checked = true;
  };
  form.elements.customActivity.onchange = () => {
    if (!form.elements.customActivity.checked)
      form.elements.activity.value = 120;
    preview();
  };
  preview();
  dlg.querySelector("#conditions").onclick = () => {
    try {
      store(compute().c);
      message.textContent = "Condições salvas no rascunho.";
    } catch (e) {
      message.textContent = e.message;
    }
  };
  form
    .querySelectorAll("input[type=number]")
    .forEach((el) => (el.onchange = preview));
  dlg.querySelector("#resultCSV").onchange = async (e) => {
    peaks.replaceChildren();
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 50000000) throw Error("CSV acima de 50 MB.");
      const csv = await file.text();
      let values,
        old = false;
      try {
        values = readCooling(csv, compute().run);
      } catch (error) {
        try {
          values = readCooling(csv, compute(true).run);
          old = true;
        } catch {
          throw error;
        }
      }
      peaks.innerHTML =
        (old
          ? "<p>Resultado antigo do Vão 6.0, sem os novos padrões de uso.</p>"
          : "") +
        "<h3>Potência total de resfriamento</h3>" +
        values
          .map(
            (p) =>
              '<div class="summary">' +
              esc(p.name) +
              " · <b>" +
              fmt(p.watts / 1000) +
              " kW</b> · " +
              esc(p.time) +
              "</div>",
          )
          .join("");
      message.textContent = "";
    } catch (err) {
      message.textContent = err.message;
    } finally {
      e.target.value = "";
    }
  };
}
