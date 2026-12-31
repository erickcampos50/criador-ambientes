import { sections, icon } from "./workspace.js";
import { surface } from "../domain/review.js";
import { esc } from "./survey.js";
import { separateHeight } from "../domain/openings.js";
import { isFree, openArea, porous, ventilated } from "../domain/openings.js";
import { thermal, summary } from "./thermal.js";
import { names, edges, recess } from "../domain/footprint.js";
import { effective, thermalParts } from "../domain/shared.js";
import { len, rnd } from "../domain/room.js";
import { segments, contacts, projection } from "../domain/geometry.js";
import { shade, contact } from "../domain/project.js";
const num = (v) => rnd(v).toLocaleString("pt-BR"),
  unit = (o) => num(o.largura) + " × " + num(o.altura) + " m";
const drawings = [
  "M4 4H28V23H4ZM16 4V23M2 26H30",
  "M7 27V2H25V27M19 15h2M4 27H28",
  "M3 26H8V4H24V26H29M11 15H21M17 11L21 15L17 19",
  "M3 6H29V24H3ZM6 10H26M6 15H26M6 20H26",
  "M4 3H28V27H4ZM4 15H28M16 3V27M7 6H13V12H7ZM19 6H25V12H19ZM7 18H13V24H7ZM19 18H25V24H19Z",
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
                ? '<p class="summary">Vão no contato · ' +
                  e.openings.join(", ") +
                  ".</p>"
                : ""),
          )
          .join("") +
        (m.paredes[n].trechos?.some((t) => t.conflito)
          ? "<br><strong>Vão não sincronizado. Confira posição, altura e folgas dos dois lados antes de usar as áreas.</strong>"
          : "") +
        "</div>"
      : "";
    return { label, details };
  };
}
function breakdown(ctx, f) {
  const p = ctx.m.paredes[f];
  if (p.trechos?.some((t) => t.conflito)) return [];
  return thermalParts(ctx.rooms, ctx.active, f).flatMap((t) =>
    t.termica && t.area > 0.000001
      ? [
          (t.vizinho === undefined
            ? p.trechos?.length
              ? "Sem vizinho · "
              : ""
            : "Com nº " + (t.vizinho + 1) + " · ") +
            num(t.area) +
            " m² · " +
            summary(t.termica, t.area),
        ]
      : [],
  );
}
export function wallPanel(
  { btn, field, row, options, note },
  ctx,
  { edit, go, add, insert, facade, clipboard, say },
) {
  const { m, i, j, q } = ctx;
  const faces = names(m);
  const p = m.paredes[i],
    o = p.aberturas[j],
    l = len(m, i),
    f = q.faces[i],
    side = contactsFor(ctx);
  let s = "";
  const cards = () =>
    row(
      ["Janela", "Porta", "Vão livre", "Grelha", "Cobogó", "Telhadinho"]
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
      "cards openings",
    );
  let header = "",
    insertPanel = "",
    list = "";
  if (j === -1) {
    const step = (delta) =>
      go(1, (i + delta + faces.length) % faces.length, -1, true);
    header =
      '<div class="switcher">' +
      btn(icon("left", 17) + '<span class="sr">Parede anterior</span>', () =>
        step(-1),
      ) +
      '<select id="faceChoice" aria-label="Escolher parede">' +
      faces
        .map(
          (name, n) =>
            '<option value="' +
            n +
            '" ' +
            (n === i ? "selected" : "") +
            ">" +
            name +
            " · " +
            num(len(m, n)) +
            " m</option>",
        )
        .join("") +
      "</select>" +
      btn(icon("right", 17) + '<span class="sr">Próxima parede</span>', () =>
        step(1),
      ) +
      "</div>";
    const conflict = p.trechos?.some((t) => t.conflito);
    if (conflict)
      header +=
        '<p class="attention">Vão não sincronizado. Confira os elementos.</p>';
    insertPanel =
      cards() +
      note(
        num(f.opaca_m2) +
          " m² de parede opaca · " +
          num(f.vaos_m2) +
          " m² de vãos",
      );
    s =
      p.aberturas
        .map((v, k) =>
          btn(
            v.tipo +
              " " +
              (k + 1) +
              (v.espelho
                ? ["Vão livre", "Cobogó"].includes(v.tipo)
                  ? " · vinculado"
                  : " · vinculada"
                : "") +
              " <small>" +
              unit(v) +
              " &nbsp; ›</small>",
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
      s += note("Parede livre. Use Inserir para adicionar elementos.");
    list = s;
    s = options("Do outro lado", "contato", contact, p.contato);
  } else {
    if (o) {
      s +=
        row(
          field("Largura (m)", "largura", o.largura, 0.2, 60) +
            field("Altura (m)", "altura", o.altura, 0.2, 8),
        ) +
        row(
          field("Da esquerda (m)", "x", o.x, isFree(o) ? 0 : 0.05, 60) +
            (o.tipo !== "Porta"
              ? field(
                  o.tipo === "Janela" ? "Peitoril (m)" : "Base do vão (m)",
                  "peitoril",
                  o.peitoril,
                  0,
                  8,
                )
              : ""),
        );
      const margin = isFree(o) ? 0 : 0.05;
      let left = margin,
        right = l - o.largura - margin;
      for (let a of p.aberturas)
        if (separateHeight(o, a)) continue;
        else if (a.x < o.x) left = Math.max(left, a.x + a.largura + 0.05);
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
      if (isFree(o)) {
        s += row(
          btn("Até o teto", () =>
            edit((r, p, a) => (a.altura = rnd(r.altura - a.peitoril)), j, true),
          ) +
            (p.aberturas.length === 1
              ? btn("Abrir toda a face", () =>
                  edit(
                    (r, p, a) =>
                      Object.assign(a, {
                        x: 0,
                        peitoril: 0,
                        largura: rnd(l),
                        altura: r.altura,
                      }),
                    j,
                    true,
                  ),
                )
              : ""),
          "faces",
        );
        s += row(
          btn("Passagem", () =>
            edit(
              (r, p, a) => Object.assign(a, { peitoril: 0, altura: 2.1 }),
              j,
              true,
            ),
          ) +
            btn("Passa-pratos", () =>
              edit(
                (r, p, a) => Object.assign(a, { peitoril: 1.1, altura: 1 }),
                j,
                true,
              ),
            ),
          "faces",
        );
        for (const part of p.trechos || []) {
          const width = rnd(part.until - part.from),
            height = Math.min(m.altura, ctx.rooms[part.vizinho].altura);
          if (width < 0.2 || (width === rnd(l) && height === m.altura))
            continue;
          if (o.espelho && o.espelho.sala !== part.vizinho) continue;
          s += row(
            btn(
              "Abrir trecho com nº " +
                (part.vizinho + 1) +
                " · " +
                num(width) +
                " × " +
                num(height) +
                " m",
              () =>
                edit(
                  (r, p, a) =>
                    Object.assign(a, {
                      x: part.from,
                      peitoril: 0,
                      largura: width,
                      altura: height,
                    }),
                  j,
                  true,
                ),
            ),
            "faces",
          );
        }
        s += note(
          "Passagem e passa-pratos ajustam a base e a altura. A largura permanece editável.",
        );
      }
      if (porous(o))
        s +=
          row(field("Área livre (%)", "livrePct", o.livrePct, 0.01, 100)) +
          note(
            "O valor inicial de 50% é ilustrativo. Confira a fração aberta da peça.",
          );
      if (ventilated(o))
        s +=
          '<div class="summary"><b>Área livre · ' +
          num(openArea(o)) +
          " m²</b><br>Comunicação permanente de ar. Sem cálculo de vazão ou de carga térmica.</div>";
    } else {
      s +=
        row(field("Projeção horizontal (m)", "avanco", p.avanco, 0.1, 4)) +
        note(
          "Abrange a parede inteira, junto ao topo. É independente da cobertura da sala.",
        );
    }
    s += row(
      btn(
        "Excluir",
        () =>
          edit((_, p) => (o ? p.aberturas.splice(j, 1) : (p.avanco = 0)), -1),
        "danger",
      ) + btn("Concluir", () => go(1), "main"),
    );
  }
  if (j === -1) {
    s += side(i).details;
    if (p.trechos?.length)
      s += note(
        "Editar esta parede atualiza a composição nos trechos compartilhados. A sequência das camadas é invertida no vizinho.",
      );
    s +=
      row(btn("Vista da fachada", () => facade(edges(m)[i].dir))) +
      row(
        btn(
          recess(m, i)
            ? "Encaixar sala no recuo"
            : "Adicionar sala nesta parede",
          () => insert(i),
        ),
      ) +
      row(
        btn("Copiar vãos", () => {
          clipboard.openings = p.aberturas.map(({ espelho, ...v }) =>
            structuredClone(v),
          );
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
  if (j !== -2 && !ventilated(o) && (o || f.opaca_m2 > 0)) {
    let target = o || { termica: p.externa || effective(m, i) },
      A = o ? o.largura * o.altura : f.opaca_m2;
    let link =
      btn(
        "Propriedades térmicas  ↗",
        () =>
          thermal(o?.tipo || "Parede", A, target.termica, (d) =>
            edit((_, p, o) => ((o || p).termica = d), j, true, !o),
          ),
        "item sel",
      ) +
      (o
        ? o.termica
          ? note(summary(o.termica, A))
          : ""
        : breakdown(ctx, i).map(note).join(""));
    s = o ? s + link : link + s;
  }

  if (j === -1)
    return (
      header +
      sections(
        [
          ["Inserir", insertPanel],
          ["Elementos · " + (p.aberturas.length + Number(!!p.avanco)), list],
          ["Detalhes", s],
        ],
        ctx.wallPart,
        "Parede",
      )
    );
  return s;
}
export function reportPanel({ btn, note }, ctx, go) {
  const { m, q, levels, floor } = ctx;
  const faces = names(m);
  const side = contactsFor(ctx);
  let s =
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
  const free = m.paredes
    .flatMap((p) => p.aberturas)
    .reduce((s, o) => s + openArea(o), 0);
  if (free > 0)
    s +=
      '<div class="summary"><b>Área livre permanente · ' +
      num(free) +
      " m²</b><br>Inclui passagens e a fração aberta de grelhas e cobogós. A área opaca exclui a peça inteira.</div>";
  s +=
    '<p class="hint">Topo · ' +
    (surface(levels, floor, ctx.active, true).rest
      ? m.topo
      : "Pavimento acima") +
    "<br>Piso · " +
    (surface(levels, floor, ctx.active, false).rest
      ? m.piso
      : "Pavimento inferior") +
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
              (v.peitoril ? " · base " + num(v.peitoril) + " m" : "") +
              (ventilated(v)
                ? " · livre " +
                  num(openArea(v)) +
                  " m²" +
                  (porous(v) ? " (" + num(v.livrePct) + "%)" : "")
                : ""),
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
  for (const [title, data, up] of [
    ["Piso", m.pisoTermico, false],
    ["Cobertura", m.tetoTermico, true],
  ]) {
    const size = surface(levels, floor, ctx.active, up).rest;
    if (data && size) s += note(title + " · " + summary(data, size));
  }
  if (m.uso)
    s += note(
      "Zona · " +
        esc(m.uso.zona || "Individual") +
        " · " +
        esc(m.uso.estado) +
        "<br>" +
        (m.uso.pessoas ?? "—") +
        " pessoas · Luz " +
        (m.uso.luz ?? "—") +
        " W · Equipamentos " +
        (m.uso.equip ?? "—") +
        " W<br>" +
        esc(m.uso.notas),
    );
  if (m.fontes)
    s += note("Confiança · " + esc(m.confianca) + " · " + esc(m.observacao));
  const properties = m.paredes.flatMap((p, n) => [
    ...breakdown(ctx, n).map((line) => faces[n] + " · " + line),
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
