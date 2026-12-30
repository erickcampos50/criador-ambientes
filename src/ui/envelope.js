import { thermal, summary } from "./thermal.js";
import { faces, len, rnd } from "../domain/room.js";
import { segments, contacts, projection } from "../domain/geometry.js";
import { shade, contact } from "../domain/project.js";
const num = (v) => rnd(v).toLocaleString("pt-BR"),
  unit = (o) => num(o.largura) + " × " + num(o.altura) + " m";
const drawings = [
  "M4 4H28V23H4ZM16 4V23M2 26H30",
  "M7 27V2H25V27M19 15h2M4 27H28",
  "M2 13L6 5H26L30 13ZM4 13V16H28V13M7 16V25M25 16V25M11 5L9 13M21 5L23 13M16 5V13",
];

function contactsFor({ rooms, active, q, m }) {
  const edges = contacts(rooms);
  return function side(n) {
    let seg = segments(rooms, active, n, edges);
    const area = seg.reduce((t, e) => t + e.area, 0),
      open = Math.max(0, q.faces[n].bruta_m2 - area);
    const label = !seg.length
      ? m.paredes[n].contato
      : open > 0.0006
        ? "Contato parcial"
        : "Divisória";
    const details = seg.length
      ? '<div class="hint">Compartilhada · ' +
        num(area) +
        " m²<br>Sem vizinho · " +
        num(open) +
        " m²" +
        seg
          .map(
            (e) =>
              "<br>Nº " +
              (e.other + 1) +
              " · " +
              num(e.from) +
              " a " +
              num(e.until) +
              " m" +
              (e.openings.length
                ? '<p class="attention">Revise o contato com o vão ' +
                  e.openings.join(", ") +
                  ".</p>"
                : ""),
          )
          .join("") +
        "</div>"
      : "";
    return { label, details };
  };
}
export function wallPanel(
  { btn, field, row, options, title, note },
  ctx,
  { edit, go, add, insert, facade, clipboard, say },
) {
  const { m, i, j, q } = ctx;
  const p = m.paredes[i],
    o = p.aberturas[j],
    l = len(m, i),
    f = q.faces[i],
    side = contactsFor(ctx);
  let s = "";
  const cards = () =>
    row(
      ["Janela", "Porta", "Telhadinho"]
        .map((v, n) =>
          btn(
            '<svg width="36" height="30" viewBox="0 0 32 30"><path d="' +
              drawings[n] +
              '" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/></svg>+ ' +
              v,
            () => add(v),
          ),
        )
        .join(""),
      "cards",
    );
  if (j === -1) {
    s =
      row(
        faces
          .map((v, n) => btn(v, () => go(1, n, -1, true), n === i ? "on" : ""))
          .join(""),
        "faces",
      ) +
      title(faces[i] + " · " + num(l) + " m") +
      note(
        num(f.opaca_m2) +
          " m² de parede opaca &nbsp;·&nbsp; " +
          num(f.vaos_m2) +
          " m² de vãos",
      ) +
      cards() +
      options("Do outro lado", "contato", contact, p.contato);
    s +=
      "<h3>Elementos (" +
      (p.aberturas.length + Number(!!p.avanco)) +
      ")</h3>" +
      p.aberturas
        .map((v, k) =>
          btn(
            v.tipo + " " + (k + 1) + " <small>" + unit(v) + " &nbsp; ›</small>",
            () => go(1, i, k),
            "item",
          ),
        )
        .join("") +
      (p.avanco
        ? btn(
            shade(p) + " <small>" + num(p.avanco) + " m &nbsp; ›</small>",
            () => go(1, i, -2),
            "item",
          )
        : "");
    if (!p.avanco && !p.aberturas.length)
      s += note("Parede livre. Escolha um elemento acima.");
  } else {
    s = btn(
      "‹ " + faces[i] + " · adicionar ou trocar elemento",
      () => go(1),
      "",
      "back",
    );
    if (o) {
      s +=
        title(
          o.tipo + " " + (j + 1) + " · " + num(o.altura * o.largura) + " m²",
        ) +
        row(
          field("Largura (m)", "largura", o.largura, 0.2) +
            field("Altura (m)", "altura", o.altura, 0.2, 8),
        ) +
        row(
          field("Da esquerda (m)", "x", o.x) +
            (o.tipo === "Janela"
              ? field("Peitoril (m)", "peitoril", o.peitoril, 0, 8)
              : ""),
        );
      let left = 0.05,
        right = l - o.largura - 0.05;
      for (let a of p.aberturas)
        if (a.x < o.x) left = Math.max(left, a.x + a.largura + 0.05);
        else if (a.x > o.x) right = Math.min(right, a.x - o.largura - 0.05);
      s +=
        '<input aria-label="Posição" id="range" type="range" min="' +
        rnd(left) +
        '" max="' +
        rnd(right) +
        '" step=".01" value="' +
        o.x +
        '">' +
        note("Posição medida pela esquerda, olhando a parede de fora.");
    } else {
      s +=
        title(
          ["Brise", "Marquise"].includes(p.protecao)
            ? p.protecao
            : "Telhadinho",
        ) +
        row(field("Projeção horizontal (m)", "avanco", p.avanco, 0.1, 4)) +
        note(
          "Abrange a parede inteira, junto ao topo. É independente da cobertura da sala.",
        );
    }
    s +=
      row(
        btn(
          "Excluir",
          () =>
            edit((_, p) => (o ? p.aberturas.splice(j, 1) : (p.avanco = 0)), -1),
          "danger",
        ) + btn("Concluir", () => go(1), "main"),
      ) + cards();
  }
  if (j === -1) {
    s += side(i).details;
    s +=
      row(btn("Vista da fachada", () => facade(i))) +
      row(btn("Adicionar sala nesta parede", () => insert(i))) +
      row(
        btn("Copiar vãos", () => {
          clipboard.openings = structuredClone(p.aberturas);
          say("Vãos copiados");
        }) +
          btn("Colar vãos", () => {
            if (!clipboard.openings) return say("Copie uma parede primeiro");
            if (!p.aberturas.length || confirm("Substituir aberturas?"))
              edit(
                (_, p) => (p.aberturas = structuredClone(clipboard.openings)),
              );
          }),
      );
    s += row(
      ["Brise", "Marquise", "Telhadinho"]
        .map((v) =>
          btn(v, () =>
            edit((_, p) => {
              p.protecao = v;
              p.avanco = v === "Brise" ? 0.35 : 1;
            }, -2),
          ),
        )
        .join(""),
      "faces",
    );
  }
  if (j !== -2) {
    let target = o || p,
      A = o ? o.largura * o.altura : f.opaca_m2;
    let link =
      btn(
        "Propriedades térmicas  ↗",
        () =>
          thermal(o?.tipo || "Parede", A, target.termica, (d) =>
            edit((_, p, o) => ((o || p).termica = d), j, true),
          ),
        "item sel",
      ) + (target.termica ? note(summary(target.termica, A)) : "");
    let pos = s.indexOf("<h2>"),
      end = s.indexOf("</h2>", pos) + 5;
    s = s.slice(0, end) + link + s.slice(end);
  }

  return s;
}
export function reportPanel({ btn, title, note }, ctx, go) {
  const { m, q, levels, floor } = ctx;
  const side = contactsFor(ctx);
  let s = "";
  s =
    title("Ficha da sala") +
    note(
      "Piso " + num(q.piso_m2) + " m² · Volume " + num(q.volume_m3) + " m³",
    ) +
    "<table><tr><th>Face</th><th>Bruta</th><th>Vãos</th><th>Opaca</th></tr>" +
    q.faces
      .map(
        (f) =>
          "<tr><td>" +
          f.nome +
          "</td><td>" +
          num(f.bruta_m2) +
          "</td><td>" +
          num(f.vaos_m2) +
          "</td><td>" +
          num(f.opaca_m2) +
          "</td></tr>",
      )
      .join("") +
    "<tr><th>Total m²</th>" +
    ["bruta_m2", "vaos_m2", "opaca_m2"]
      .map((k) => "<th>" + num(q.faces.reduce((s, a) => s + a[k], 0)) + "</th>")
      .join("") +
    "</tr></table>";
  s +=
    '<p class="hint">Topo · ' +
    m.topo +
    "<br>Piso · " +
    m.piso +
    "<br>Azimute inicial de 0° e medidas de partida são exemplos. Confira antes de usar.</p>";
  m.paredes.forEach((p, n) => {
    s +=
      btn(
        faces[n] +
          " · " +
          num(q.faces[n].azimute) +
          "° <small>" +
          side(n).label +
          " ›</small>",
        () => go(1, n, -1, true),
        "item",
      ) +
      side(n).details +
      note(
        p.aberturas
          .map(
            (v) =>
              v.tipo +
              " " +
              unit(v) +
              " · " +
              num(v.x) +
              " m da esquerda" +
              (v.peitoril ? " · peitoril " + num(v.peitoril) + " m" : ""),
          )
          .concat(
            p.avanco ? [shade(p) + " · projeção " + num(p.avanco) + " m"] : [],
          )
          .join("<br>") || "Sem aberturas",
      );
  });
  const upper = (levels[floor + 1] || []).reduce(
    (t, r) => t + projection(m, r),
    0,
  );
  if (upper)
    s += note(
      "Projeção do pavimento acima · " +
        num(upper) +
        " m². Confira altura e cobertura.",
    );
  const properties = m.paredes.flatMap((p, n) => [
    ...(p.termica
      ? [faces[n] + " · " + summary(p.termica, q.faces[n].opaca_m2)]
      : []),
    ...p.aberturas.flatMap((o, index) =>
      o.termica
        ? [
            faces[n] +
              " / " +
              o.tipo +
              " " +
              (index + 1) +
              " · " +
              summary(o.termica, o.altura * o.largura),
          ]
        : [],
    ),
  ]);
  if (properties.length)
    s += "<h3>Propriedades informadas</h3>" + properties.map(note).join("");
  s += note(
    "Salvar baixa um JSON editável. Use Abrir para continuar. O arquivo descreve a geometria e não calcula a carga térmica.",
  );
  return s;
}
