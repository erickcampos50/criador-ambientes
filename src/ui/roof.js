import { area } from "../domain/footprint.js";
import {
  tiles,
  ceilings,
  flatRoofs,
  pitched,
  roofName,
  roofData,
} from "../domain/constructions.js";
import { thermal, summary } from "./thermal.js";

export function roofPanel(
  { title, note, row, btn },
  m,
  change,
  save,
  surface = area(m),
) {
  const current = pitched[m.topo];

  const choice = (label, selected, next) =>
    btn(
      label + (selected ? " ✓" : ""),
      () => {
        if (!selected) change(next);
      },
      selected ? "on" : "",
    );
  let s =
    title("Acima da sala") +
    note(
      "O pé-direito vai até a face interna do teto. As áreas usam a projeção horizontal.",
    );
  if (!surface)
    return (
      s +
      note(
        "Toda a área está vinculada ao pavimento superior. Edite a laje pelo botão acima.",
      )
    );
  if (surface < area(m) - 0.0001)
    s += note(
      "A escolha abaixo vale para os " +
        surface.toLocaleString("pt-BR") +
        " m² sem laje vinculada.",
    );
  s += row(
    choice("Telhado", !!current, roofName("Fibrocimento", "Forro PVC")) +
      Object.keys(flatRoofs)
        .map((name) => choice(name, m.topo === name, name))
        .join(""),
    "roof-choices",
  );
  if (current) {
    s +=
      "<h3>Tipo de telha</h3>" +
      row(
        Object.keys(tiles)
          .map((tile) =>
            choice(tile, tile === current.tile, roofName(tile, current.lining)),
          )
          .join(""),
        "roof-choices",
      );
    s +=
      "<h3>Fechamento interno</h3>" +
      row(
        ceilings
          .map((lining) =>
            choice(
              lining,
              lining === current.lining,
              roofName(current.tile, lining),
            ),
          )
          .join(""),
        "roof-choices",
      );
    s += note(
      current.lining === "Sem forro"
        ? "Sem forro, informe um pé-direito médio para estimar o volume. A inclinação no desenho é ilustrativa."
        : "O espaço entre telha e fechamento fica fora do volume da sala. A inclinação é ilustrativa.",
    );
  } else if (m.topo === "Pavimento acima")
    s += note("Indica a vizinhança. Para criar um andar, use Pavimento.");
  else if (m.topo === "Em aberto")
    s += note(
      "Cobertura ainda não definida. Selecione Telhado para combinar telha e forro.",
    );
  s += '<div class="summary"><b>' + m.topo + "</b></div>";
  s += btn(
    "Cobertura · propriedades térmicas ↗",
    () =>
      thermal("Cobertura", surface, m.tetoTermico || roofData(m.topo), save),
    "item sel",
  );
  s += m.tetoTermico
    ? note(summary(m.tetoTermico, surface))
    : note(
        "Sem composição aplicada. Confira os exemplos e a fonte antes de aplicar.",
      );
  return s;
}
