import { coordinates } from "./positions.js";
import { contacts, totals } from "../domain/geometry.js";
import { rnd } from "../domain/room.js";
const num = (v) => rnd(v).toLocaleString("pt-BR");
export function floorPanel(
  { btn, row, note },
  { rooms, floor, active, levels, map, mode, marked },
  {
    load,
    setView,
    place,
    demo,
    editRoom,
    insert,
    removeRoom,
    shape,
    stack,
    removeFloor,
  },
) {
  const t = totals(rooms);
  let s = row(
    levels
      .map((_, k) =>
        btn(k ? "P" + k : "Térreo", () => load(k), floor === k ? "on" : ""),
      )
      .join(""),
    "floors",
  );
  s += row(
    btn(map ? "Ver 3D" : "Mover na planta", () => setView(!map, mode), "main") +
      ["Isolar", "Prédio", "Transp."]
        .map((name, n) =>
          btn(name, () => setView(false, n), mode === n && !map ? "on" : ""),
        )
        .join(""),
    "faces",
  );
  const r = rooms[active];
  if (r) {
    s +=
      '<div class="summary"><b>Nº ' +
      (active + 1) +
      " · " +
      r.nome.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
      "</b> · " +
      num(r.largura) +
      " × " +
      num(r.profundidade) +
      " m</div>";
    s += row(
      btn("Editar nº " + (active + 1), editRoom, "main") +
        btn("Duplicar", () => insert(1, "Cópia")) +
        btn("Excluir", removeRoom, "danger"),
    );
    s += row(
      btn("Posição X/Y", () => coordinates(r, (d) => place(active, d))) +
        btn("Exemplo 3 pisos", demo),
    );
  }
  s += note(
    map
      ? "Arraste para mover ou puxe o canto laranja para ajustar. Azul indica janela, laranja indica porta, verde tracejado indica vão livre e roxo indica grelha ou cobogó. Vizinhos podem se deslocar."
      : "Toque no 3D para selecionar. Ativo em verde. Coberturas ocultas.",
  );
  s += row(
    btn("+ Sala", () => insert(1)) +
      btn("+ Corredor", () => insert(0, "Corredor")) +
      btn("+ L", () => shape(2)) +
      btn("+ U", () => shape(3)),
    "faces additions",
  );
  s +=
    "<h3>Adicionar andar acima</h3>" +
    row(
      btn("Vazio", () => stack(0)) +
        btn("Duplicar piso", () => stack(1)) +
        btn("Só marcados", () => stack(2)),
      "faces",
    );
  rooms.forEach(
    (r, n) =>
      (s += row(
        '<input aria-label="Marcar ambiente ' +
          (n + 1) +
          '" style="flex:0 0 23px" type=checkbox data-room="' +
          n +
          '" id="check' +
          n +
          '" ' +
          (marked.has(n) ? "checked" : "") +
          ">" +
          btn(
            n +
              1 +
              " · " +
              r.nome.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
              " · " +
              num(r.largura) +
              " × " +
              num(r.profundidade),
            () => load(floor, n),
            active === n ? "sel" : "",
          ),
      )),
  );
  s += note(
    "Neste piso · " +
      num(t.volume) +
      " m³ · Divisórias " +
      num(t.divisorias) +
      " m² · Paredes sem vizinho " +
      num(t.perimetroBruto_m2) +
      " m²",
  );
  s += contacts(rooms)
    .map((e) =>
      note(
        "Nº " +
          (e.a + 1) +
          " ↔ " +
          (e.b + 1) +
          " · " +
          num(e.comprimento) +
          " m compartilhados",
      ),
    )
    .join("");
  s += note(
    "L e U são ambientes únicos. Ajuste as alas e a faixa frontal na aba Sala.",
  );
  if (levels.length > 1)
    s += row(btn("Excluir pavimento atual", removeFloor, "danger"));
  return s;
}
