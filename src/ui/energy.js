import { sheet, group, input, esc, fmt } from "./survey.js";
import {
  climate,
  specs,
  energyModel,
  readCooling,
  validClimate,
} from "../domain/energy.js";
export function energyPanel(state, store) {
  const body =
    "<p>Estudo preliminar de resfriamento ideal por zona, em um dia de verão com céu claro. Os valores iniciais são fictícios. Revise o clima local e o uso dos ambientes.</p>" +
    group(
      Object.entries(specs).map(([key, [label, min, max]]) =>
        input(
          key,
          label,
          (state.clima || climate)[key],
          min,
          max,
          ["month", "day"].includes(key) ? 1 : "any",
        ),
      ),
    ) +
    '<button type="button" class="item" id="conditions">Guardar condições no projeto</button><p>Salve o JSON do projeto para reabrir estas condições.</p>' +
    '<div id="limitations"></div><label class="tick"><input type="checkbox" name="ack">Revisei as hipóteses para este ensaio</label>' +
    '<details open><summary>Executar e ler o resultado</summary><p>Baixe o modelo e execute no computador com EnergyPlus 25.1. Na pasta do arquivo, use</p><code>energyplus -d saida vao.epJSON</code><p>Verifique o eplusout.err e abra o arquivo eplusout.csv da pasta de saída.</p><label>Resultados do EnergyPlus<input id="resultCSV" type="file" accept=".csv"></label><div id="peaks"></div></details>';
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
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
    return false;
  });
  const form = dlg.querySelector("form"),
    message = dlg.querySelector("[role=alert]"),
    peaks = dlg.querySelector("#peaks");
  function compute() {
    const data = new FormData(form),
      c = Object.fromEntries(
        Object.keys(specs).map((key) => [
          key,
          data.get(key) === "" ? null : +data.get(key),
        ]),
      );
    if (!validClimate(c))
      throw Error("Confira a data, os bulbos e os demais campos de clima.");
    const run = energyModel(state.levels, c);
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
        "</ul></div>";
      message.textContent = "";
    } catch (e) {
      box.replaceChildren();
      message.textContent = e.message;
    }
  }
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
      const values = readCooling(csv, compute().run);
      peaks.innerHTML =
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
