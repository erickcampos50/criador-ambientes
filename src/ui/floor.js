import { coordinates } from "./positions.js";
import { contacts, totals } from "../domain/geometry.js";
import { rnd } from "../domain/room.js";
import { esc } from "./survey.js";
import { sections } from "./workspace.js";
const num = (v) => rnd(v).toLocaleString("pt-BR");
export function floorPanel(
  { btn, row, note },
  { rooms, floor, active, levels, map, mode, marked, floorPart },
  {
    load,
    setView,
    place,
    editRoom,
    insert,
    removeRoom,
    shape,
    stack,
    removeFloor,
  },
) {
  const t = totals(rooms),
    r = rooms[active];
  const head =
    '<div class="switcher"><select id="floorChoice" aria-label="Escolher pavimento">' +
    levels
      .map(
        (rs, k) =>
          '<option value="' +
          k +
          '" ' +
          (k === floor ? "selected" : "") +
          ">" +
          (k ? "P" + k : "Térreo") +
          " · " +
          num(totals(rs).area) +
          " m²</option>",
      )
      .join("") +
    "</select>" +
    btn(map ? "Ver 3D" : "Mover na planta", () => setView(!map, mode), "tint") +
    "</div>";
  const current = r
    ? '<div class="focusRow"><div><b>Nº ' +
      (active + 1) +
      " · " +
      esc(r.nome) +
      "</b><small>" +
      num(r.largura) +
      " × " +
      num(r.profundidade) +
      " m</small></div>" +
      btn("Editar nº " + (active + 1), editRoom, "tint") +
      "</div>" +
      row(
        btn("Duplicar", () => insert(1, "Cópia")) +
          btn("Posição X/Y", () => coordinates(r, (d) => place(active, d))) +
          btn("Excluir", removeRoom, "danger"),
        "faces",
      )
    : "";
  const list = rooms
    .map(
      (room, n) =>
        '<div class="pickRoom" data-listroom><input aria-label="Marcar ambiente ' +
        (n + 1) +
        '" type="checkbox" data-room="' +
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
            esc(room.nome) +
            "<small>" +
            num(room.largura) +
            " × " +
            num(room.profundidade) +
            "</small>",
          () => load(floor, n),
          n === active ? "sel" : "",
        ) +
        "</div>",
    )
    .join("");
  const manage =
    current +
    row(
      btn("+ Sala", () => insert(1)) +
        btn("+ Corredor", () => insert(0, "Corredor")) +
        btn("+ L", () => shape(2)) +
        btn("+ U", () => shape(3)),
      "faces additions",
    ) +
    (map
      ? note("Arraste para mover. Puxe o canto laranja para ajustar a sala.")
      : "") +
    (r
      ? "<h3>Selecionar ambientes</h3>" +
        (rooms.length > 4
          ? '<input id="roomFilter" aria-label="Filtrar ambientes" placeholder="Filtrar por nome ou número"><p id="noRoom" hidden>Nenhum ambiente encontrado.</p>'
          : "") +
        list
      : "");
  const floors =
    "<h3>Adicionar andar acima</h3>" +
    row(
      btn("Vazio", () => stack(0)) +
        (r
          ? btn("Duplicar piso", () => stack(1)) +
            btn("Só marcados", () => stack(2))
          : ""),
      "faces",
    ) +
    '<p id="markCount"></p>' +
    "<h3>Visualização em 3D</h3>" +
    row(
      ["Isolar", "Prédio", "Transp."]
        .map((name, n) =>
          btn(name, () => setView(false, n), mode === n && !map ? "on" : ""),
        )
        .join(""),
      "faces",
    ) +
    (levels.length > 1
      ? row(btn("Excluir pavimento atual", removeFloor, "danger"))
      : "");
  const info =
    '<div class="summary"><b>' +
    num(t.area) +
    " m² · " +
    num(t.volume) +
    " m³</b><br>Divisórias · " +
    num(t.divisorias) +
    " m²<br>Paredes sem vizinho · " +
    num(t.perimetroBruto_m2) +
    " m²</div>" +
    "<h3>Contatos entre ambientes</h3>" +
    (contacts(rooms)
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
      .join("") || note("Sem paredes compartilhadas.")) +
    note(
      "L e U são ambientes únicos. Ajuste as alas e a faixa frontal em Sala.",
    ) +
    note(
      "Na planta, azul indica janela, laranja indica porta, verde tracejado indica vão livre e roxo indica grelha ou cobogó.",
    );
  return (
    head +
    sections(
      [
        ["Ambientes", manage],
        ["Andares", floors],
        ["Resumo", info],
      ],
      floorPart,
      "Pavimento",
    )
  );
}
