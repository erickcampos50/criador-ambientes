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
  { choice, note, row, btn },
  m,
  change,
  save,
  surface = area(m),
) {
  const current = pitched[m.topo];

  let s = "";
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
  s += choice(
    "Acima do ambiente",
    ["Telhado", ...Object.keys(flatRoofs)],
    current ? "Telhado" : m.topo,
    (v) => change(v === "Telhado" ? roofName("Fibrocimento", "Forro PVC") : v),
  );
  if (current) {
    s += row(
      choice("Telha", Object.keys(tiles), current.tile, (v) =>
        change(roofName(v, current.lining)),
      ) +
        choice("Fechamento", ceilings, current.lining, (v) =>
          change(roofName(current.tile, v)),
        ),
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
