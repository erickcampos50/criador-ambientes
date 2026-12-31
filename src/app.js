import {
  workspace,
  chooser,
  icon,
  bindSections,
  fold,
} from "./ui/workspace.js";
import { estimatePanel } from "./ui/estimate.js";
import { climate } from "./domain/energy.js";
import { kindOf, profileNames, resolveUse } from "./domain/defaults.js";
import { survey, usePanel } from "./ui/survey.js";
import { review, verticalTools, verticalInfo } from "./ui/review.js";
import { changeReport, inspect, surface, batch, id } from "./domain/review.js";
import { energyPanel } from "./ui/energy.js";
import { roofPanel } from "./ui/roof.js";
import { persist, restore } from "./storage.js";
import { names, area, edges, recess } from "./domain/footprint.js";
import { prepareEdit, sync, copySelection } from "./domain/shared.js";
import { thermal, summary } from "./ui/thermal.js";
import { polygon } from "./domain/room.js";
import { updatePanel } from "./ui/update.js";
import { layout, push } from "./domain/geometry.js";
import {
  readProject,
  exportProject,
  historyStack,
  roofs,
  bases,
} from "./domain/project.js";
import { plan } from "./render/plan.js";
import { wallPanel, reportPanel } from "./ui/envelope.js";
import { floorPanel } from "./ui/floor.js";
import { init } from "./render/scene.js";
import { room, valid, space, metrics, rnd } from "./domain/room.js";
const $ = (s) => document.getElementById(s),
  P = $("panel"),
  num = (v) => rnd(v).toLocaleString("pt-BR");
let m = { ...room(), nome: "Sala" },
  i = 0,
  j = -1,
  tab = 0,
  cut = false,
  history = historyStack(),
  moving = true,
  timer;
let rooms = [m],
  active = 0;

let levels = [layout(rooms)],
  floor = 0,
  mode = 0,
  map = false;
const clipboard = {};
let wallPart = 0,
  floorPart = 0;
const uiShell = workspace(() => {
  if (tab === 1 && j !== -1) go(1);
  else if (tab !== 0) go(0);
});

const overlay = document.createElement("div");
overlay.className = "plan";
$("stage").append(overlay);
const marked = new Set();
let clima;
const state = () => ({ levels, floor, active, ...(clima ? { clima } : {}) });
const badge = document.createElement("small");
badge.id = "draft";
badge.setAttribute("role", "status");
$("info").after(badge);
let pending = false;
function flush() {
  if (!pending) return;
  pending = false;
  try {
    persist(state());
    badge.textContent = "Salvo localmente";
  } catch {
    badge.textContent = "Salve em JSON · sem rascunho";
  }
}
function queueSave() {
  pending = true;
  queueMicrotask(flush);
}
window.addEventListener("pagehide", flush);
function snapshot() {
  queueSave();
  history.record(state());
}
function load(k, n = 0) {
  if (floor !== k || levels[k] !== rooms) marked.clear();
  floor = k;
  rooms = levels[k];
  active = n;
  m = rooms[n] || {
    ...room(),
    azimute: levels.flat()[0]?.azimute ?? 0,
    nome: "Vazio",
  };
  const warnings = sync(rooms);
  go(4, 0);
  if (warnings.length) say(warnings[0]);
}
function stageChange(next, k, n) {
  const rs = next[k];
  push(rs, n);
  sync(rs);
  const changes = changeReport(levels, k, rs, n);
  return (
    !changes.length ||
    confirm(
      "Confira antes de aplicar\n\n" +
        changes.join("\n") +
        "\n\nAplicar a alteração?",
    )
  );
}
function commit(next, n, k = floor) {
  if (n != null && !stageChange(next, k, n)) return false;
  next.forEach(sync);
  snapshot();
  levels = next;
  const previous = tab,
    previousFace = i;
  load(floor, active);
  if (previous !== 4) go(previous, previousFace);
  return true;
}
function place(n, d) {
  if (!valid({ ...rooms[n], ...d }))
    return (say("Confira medidas e aberturas."), render());
  if (Object.keys(d).some((key) => rooms[n][key] !== d[key])) {
    const next = structuredClone(levels);
    const target = next[floor][n];
    for (const key of ["largura", "profundidade"])
      if (target.fontes && d[key] != null && target[key] !== d[key])
        target.fontes[key] = "A confirmar";
    Object.assign(target, d);
    if (!stageChange(next, floor, n)) return render();
    snapshot();
    levels = next;
  }
  load(floor, n);
}
function removeRoom() {
  snapshot();
  marked.clear();
  rooms.splice(active, 1);
  load(floor, Math.max(0, active - 1));
}
function removeFloor() {
  if (confirm("Excluir este andar?")) {
    snapshot();
    levels.splice(floor, 1);
    load(Math.max(0, floor - 1));
  }
}
function setView(value, mv) {
  map = value;
  mode = mv;
  go(4);
}
function insert(f, type = "Sala") {
  const inset = type === "Sala" && recess(m, f);
  if (inset && (rnd(inset.largura) < 1 || rnd(inset.profundidade) < 1))
    return say("O recuo precisa ter pelo menos 1 m em cada direção.");
  let c =
    type === "Cópia"
      ? copySelection(rooms, [active])[0]
      : {
          ...room(
            type === "Corredor" ? 8 : 4,
            type === "Corredor" ? 1.5 : 4,
            m.altura,
          ),
          nome: type,
          azimute: m.azimute,
        };
  const e = edges(m)[f];
  c.x = e.dir % 2 ? e.fixed - (e.dir === 3 ? c.largura : 0) : e.low;
  c.y = e.dir % 2 ? e.low : e.fixed - (e.dir === 0 ? c.profundidade : 0);
  if (inset)
    Object.assign(
      c,
      Object.fromEntries(Object.entries(inset).map(([k, v]) => [k, rnd(v)])),
    );
  if (!rooms.length) c.x = c.y = 0;
  const next = structuredClone(levels);
  if (type === "Cópia") {
    c.perfil ??= kindOf(c);
    const base = c.nome.replace(/\s*\d+$/, "").trim() || "Sala";
    let counter = 1;
    while (levels.flat().some((r) => r.nome === c.nome))
      c.nome = base + " " + (floor + 1) + String(counter++).padStart(2, "0");
  }
  next[floor].push(c);
  if (!stageChange(next, floor, rooms.length)) return;
  snapshot();
  levels = next;
  load(floor, next[floor].length - 1);
}
function shape(n) {
  snapshot();
  let x = Math.max(0, ...rooms.map((r) => r.x + r.largura)),
    a = rooms.length;
  const forma = n === 2 ? "L" : "U";
  rooms.push({
    ...polygon(forma, m.altura),
    azimute: m.azimute,
    x,
    y: 0,
    nome: "Sala em " + forma,
  });
  load(floor, a);
}
function demo() {
  if (!confirm("Abrir exemplo em outro projeto? Desfazer recupera o anterior."))
    return;
  snapshot();
  clima = undefined;
  levels = [0, 1, 2].map((k) => {
    let rs = [];
    for (let n = 0; n < 4 - k; n++) {
      let r = {
        ...room(5, 5, 3),
        nome: "Sala " + (100 * k + n + 1),
        perfil: "Sala de aula",
        x: n * 5,
        y: 0,
      };
      r.paredes[0].aberturas.push(space(r, 0, "Janela"));
      r.paredes[0].avanco = 0.6;
      r.paredes[0].protecao = k === 1 ? "Brise" : "Marquise";
      rs.push(r);
    }
    rs.push({ ...room((4 - k) * 5, 2, 3), nome: "Corredor", x: 0, y: 5 });
    return rs;
  });
  mode = 1;
  map = false;
  load(0);
}
function stack(t) {
  let a =
    t === 0
      ? []
      : t === 1
        ? structuredClone(rooms)
        : copySelection(
            rooms,
            rooms.map((_, n) => n).filter((n) => marked.has(n)),
          );
  if (t === 2 && !a.length) return say("Marque salas em Ambientes.");
  let next = structuredClone(levels);
  next.splice(floor + 1, 0, a);
  next.forEach(sync);
  if (
    a.length &&
    confirm(
      "Adaptar o novo piso? Os ambientes serão numerados e as lajes coincidentes serão vinculadas. Zonas copiadas recebem o sufixo do novo andar. Ambientes protegidos serão preservados. Cancelar mantém uma cópia literal.",
    )
  ) {
    const keys = a.map((_, n) => id(floor + 1, n));
    next = batch(next, keys, { number: true, keep: true }).next;
    next[floor + 1].forEach((r) => {
      if (!r.protegido && r.uso?.zona) r.uso.zona += " P" + (floor + 1);
    });
    next = batch(next, [...keys, ...rooms.map((_, n) => id(floor, n))], {
      link: "sim",
      keep: true,
    }).next;
  }
  snapshot();
  levels = next;
  map = false;
  mode = 1;
  floorPart = 0;
  load(floor + 1);
}
function say(s) {
  $("toast").textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").textContent = ""), 3100);
}
let view;
try {
  view = init(
    $("stage"),
    (f, k = -1, z) => {
      uiShell.reveal();
      if (f === -3) {
        floorPart = 0;
        return load(z, k);
      }
      if (tab === 4) return;
      if (f < 0) go(f === -1 ? 0 : 2);
      else go(1, f, k);
    },
    () => spin(false),
  );
} catch (e) {
  $("toast").textContent = "Abra o arquivo no Chrome com WebGL 2 ativado.";
  throw e;
}
function spin(b) {
  moving = b;
  view.spin(b);
  const btn = $("spin");
  btn.innerHTML = icon(b ? "pause" : "spin", 19);
  btn.title = b ? "Pausar giro" : "Retomar giro";
  btn.setAttribute("aria-label", btn.title);
  $("spin").className = b ? "on" : "";
}
function go(t, f = i, k = -1, focus = false) {
  if (!rooms.length) t = 4;
  if (t !== 4 || tab !== 4) floorPart = 0;
  if (t !== 1 || tab !== 1) wallPart = 0;
  spin(false);
  tab = t;
  i = m.paredes[f] ? f : 0;
  j = k;
  render();
  if (focus) view.focus(edges(m)[i].dir);
  if (t === 4 && !map) view.focus(0.25, false);
}
function edit(fn, k = j, keep = false, thermalEdit = false) {
  spin(false);
  let copy = structuredClone(m);
  fn(copy, copy.paredes[i], copy.paredes[i].aberturas[j]);
  if (!valid(copy)) {
    say("Confira as medidas e o espaço entre os vãos.");
    render(true);
    return;
  }
  if (!thermalEdit && JSON.stringify(copy) === JSON.stringify(m)) {
    j = k;
    render(keep);
    return;
  }
  const trial = structuredClone(rooms);
  const current = copy.paredes[i].aberturas[k];
  const original = m.paredes[i].aberturas[j];
  if (
    original &&
    current?.fonteMedida &&
    j === k &&
    ["x", "largura", "altura", "peitoril"].some(
      (key) => current[key] !== original[key],
    )
  )
    current.fonteMedida = "A confirmar";
  try {
    prepareEdit(trial, active, i, copy, thermalEdit);
  } catch (e) {
    say(e.message);
    render(true);
    return;
  }
  trial[active] = copy;
  if (
    ["largura", "profundidade", "altura", "alaE", "alaD", "base"].some(
      (key) => m[key] !== copy[key],
    )
  ) {
    const next = levels.slice();
    next[floor] = trial;
    if (!stageChange(next, floor, active)) {
      render(true);
      return;
    }
  }
  for (const key of [
    "largura",
    "profundidade",
    "altura",
    "alaE",
    "alaD",
    "base",
    "azimute",
    "topo",
    "piso",
  ])
    if (copy.fontes && copy[key] !== m[key]) copy.fontes[key] = "A confirmar";
  if (thermalEdit) delete copy.paredes[i].externa;
  snapshot();
  const old = m;
  rooms = levels[floor] = trial;
  m = copy;
  rooms[active] = m;
  if (old.azimute !== m.azimute)
    for (const r of levels.flat()) {
      r.azimute = m.azimute;
      if (r.fontes) r.fontes.azimute = "A confirmar";
    }
  const warnings = sync(rooms);
  j = current ? copy.paredes[i].aberturas.indexOf(current) : k;
  if (warnings.length) say(warnings[0]);
  render(keep);
}
function add(kind) {
  if (kind === "Telhadinho") {
    edit(
      (_, p) => ((p.protecao = "Telhadinho"), (p.avanco = p.avanco || 0.9)),
      -2,
    );
    return;
  }
  let o = space(m, i, kind);
  if (!o) return say("Sem espaço livre. Reduza ou desloque uma abertura.");
  edit((_, p) => p.aberturas.push(o), m.paredes[i].aberturas.length);
}
function render(keep = false) {
  let p = m.paredes[i],
    o = p.aberturas[j],
    q = metrics(m),
    fields = [],
    actions = [];
  function btn(s, fn, c = "", id = "") {
    return (
      "<button " +
      (id ? 'id="' + id + '" ' : "") +
      'class="' +
      c +
      '" data-a="' +
      (actions.push(fn) - 1) +
      '">' +
      s +
      "</button>"
    );
  }
  function choice(label, values, value, action) {
    return (
      "<label>" +
      label +
      '<select data-choice="' +
      (actions.push(action) - 1) +
      '">' +
      values
        .map(
          (v) =>
            "<option " +
            (value === v ? "selected" : "") +
            ">" +
            v +
            "</option>",
        )
        .join("") +
      "</select></label>"
    );
  }
  function field(title, key, val, min = 0.05, max = 30, step = 0.01) {
    return (
      "<label>" +
      title +
      '<input type="number" inputmode="decimal" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      val +
      '" data-f="' +
      (fields.push([key, min, max]) - 1) +
      '"></label>'
    );
  }
  function options(title, key, arr, val) {
    return (
      "<label>" +
      title +
      '<select data-f="' +
      (fields.push([key]) - 1) +
      '">' +
      arr
        .map(
          (s) =>
            "<option " + (val === s ? "selected" : "") + ">" + s + "</option>",
        )
        .join("") +
      "</select></label>"
    );
  }
  let s = "",
    row = (v, c = "") => '<div class="row ' + c + '">' + v + "</div>",
    note = (v) => "<p>" + v + "</p>";
  const ui = { choice, btn, field, options, row, note },
    ctx = { m, i, j, q, levels, floor, rooms, active };
  const placeName = floor ? "P" + floor : "Térreo";
  const labels = [
    m.nome,
    j === -1
      ? "Paredes"
      : o
        ? o.tipo + " " + (j + 1)
        : p.protecao || "Proteção",
    "Cobertura",
    "Ficha",
    "Pavimento",
    "Piso e orientação",
  ];
  const sub =
    tab === 0
      ? placeName + " · " + num(q.piso_m2) + " m²"
      : tab === 4
        ? placeName +
          " · " +
          rooms.length +
          (rooms.length === 1 ? " ambiente" : " ambientes")
        : m.nome + " · " + (tab === 1 && j !== -1 ? names(m)[i] : placeName);
  uiShell.heading(
    labels[tab],
    sub + (tab === 1 && o ? " · " + num(o.largura * o.altura) + " m²" : ""),
    tab,
  );
  $("info").innerHTML =
    num(q.piso_m2) + " m² &nbsp;·&nbsp; " + num(q.volume_m3) + " m³";
  $("undo").disabled = !history.canUndo;
  $("redo").disabled = !history.canRedo;
  if (tab === 0) {
    const profile = kindOf(m);
    const { u, missing, fallback } = resolveUse(m, clima || climate);
    s =
      '<div class="profileLine"><label>Uso do ambiente<select id="profile">' +
      profileNames
        .map(
          (name) =>
            "<option " +
            (name === profile ? "selected" : "") +
            ">" +
            name +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      btn(icon("survey", 19) + "Vistoria rápida", showSurvey, "", "quick") +
      "</div>" +
      row(
        field("Largura (m)", "largura", m.largura, 1, 60) +
          field("Profund. (m)", "profundidade", m.profundidade, 1, 60) +
          field("Pé-direito (m)", "altura", m.altura, 2.4, 8),
      );
    if (m.forma)
      s +=
        "<h3>Recorte em " +
        m.forma +
        "</h3>" +
        row(
          field("Faixa frontal (m)", "base", m.base, 0.3, 60) +
            field("Ala esq. (m)", "alaE", m.alaE, 0.3, 60) +
            (m.forma === "U"
              ? field("Ala dir. (m)", "alaD", m.alaD, 0.3, 60)
              : ""),
        ) +
        note(
          "A faixa frontal ocupa toda a largura. As alas se estendem até os fundos. Mantenha 30 cm livres em cada trecho.",
        );
    s +=
      '<div class="shortcuts">' +
      btn(icon("wall", 24) + "Paredes", () => go(1)) +
      btn(icon("roof", 24) + "Cobertura", () => go(2)) +
      btn(icon("base", 24) + "Piso e norte", () => go(5)) +
      btn(icon("users", 24) + "Uso e zona", showUsage, "", "usage") +
      "</div>" +
      '<p class="helper">' +
      (missing.length
        ? "Preencha os dados específicos em Uso e zona."
        : (fallback.length ? "Padrões" : "Informado") +
          " · " +
          u.pessoas +
          " pess. · " +
          num(u.luz + u.equip) +
          " W (luz + equip.)") +
      "</p>";
  } else if (tab === 5) {
    const below = surface(levels, floor, active, false);
    s =
      '<label>Nome do ambiente<input type="text" maxlength="120" id="label"></label>' +
      row(
        field("Azimute geral (°)", "azimute", m.azimute, 0, 359.99) +
          (below.rest
            ? options(
                below.linked
                  ? "Base restante ( " + num(below.rest) + " m² )"
                  : "Abaixo do piso",
                "piso",
                bases,
                m.piso,
              )
            : note(
                "Laje sobre pavimento inferior · " + num(below.linked) + " m²",
              )),
      ) +
      note(
        "Norte = 0°, leste = 90°. O azimute vale para todos os andares. Girar a câmera não o altera. Medidas internas, em metros.",
      );
    if (below.rest)
      s +=
        btn(
          "Piso · propriedades térmicas ↗",
          () =>
            thermal(
              "Piso",
              surface(levels, floor, active, false).rest,
              m.pisoTermico,
              (d) => edit((r) => (r.pisoTermico = d), j, true),
            ),
          "item sel",
        ) +
        (m.pisoTermico
          ? note(
              summary(
                m.pisoTermico,
                surface(levels, floor, active, false).rest,
              ),
            )
          : "");
  } else if (tab === 4) {
    s = floorPanel(
      { btn, row, note },
      { rooms, floor, active, levels, map, mode, marked, floorPart },
      {
        load,
        setView,
        place,
        demo,
        editRoom: () => go(0),
        insert,
        removeRoom,
        shape,
        stack,
        removeFloor,
      },
    );
  } else if (tab === 1) {
    s = wallPanel(
      ui,
      { ...ctx, wallPart },
      {
        edit,
        go,
        add,
        insert,
        facade: view.facade,
        clipboard,
        say,
      },
    );
  } else if (tab === 2) {
    s = roofPanel(
      ui,
      m,
      (topo) => {
        if (
          m.tetoTermico &&
          !confirm(
            "Trocar a cobertura e retirar a composição térmica anterior? Você pode desfazer esta alteração.",
          )
        )
          return render(true);
        cut = false;
        edit(
          (r) => {
            r.topo = topo;
            delete r.tetoTermico;
          },
          -1,
          true,
        );
      },
      (data) => edit((r) => (r.tetoTermico = data), -1, true),
      surface(levels, floor, active, true).rest,
    );
  } else {
    s = reportPanel(ui, ctx, go);
  }
  const issues = inspect(levels, clima?.target);
  const urgent = issues.filter((a) =>
    a.items.some(
      (t) =>
        t.kind === "Geometria" ||
        t.kind === "Uso" ||
        /Confirmar .*m²/.test(t.text),
    ),
  ).length;
  $("critical").hidden = !urgent;
  $("critical").textContent = urgent || "";
  $("estimate").disabled = !rooms.length;
  $("estimate").title = rooms.length
    ? "Estimar apenas " + m.nome
    : "Adicione um ambiente";
  $("estimateLabel").textContent =
    tab === 4 && rooms.length ? "Est. nº " + (active + 1) : "Estimar";
  $("home").disabled = !rooms.length;
  const upper =
    tab === 2 || tab === 3 ? surface(levels, floor, active, true) : null;
  if (upper?.total)
    s =
      '<button id="vertical" class="item sel">Laje entre pisos · ' +
      num(upper.total) +
      " m² ↗</button>" +
      s;
  if (tab === 3 || tab === 2) s += verticalInfo(levels, floor, active);
  updatePanel(P, s, keep);
  bindSections(P, (n) => {
    if (tab === 1) wallPart = n;
    else if (tab === 4) floorPart = n;
  });
  if ($("roomFilter"))
    $("roomFilter").oninput = (e) => {
      const term = fold(e.target.value.trim());
      let count = 0;
      P.querySelectorAll("[data-listroom]").forEach((el) => {
        el.hidden = !fold(
          el.querySelector("button").firstChild.textContent,
        ).includes(term);
        if (!el.hidden) count++;
      });
      $("noRoom").hidden = count > 0;
    };
  if ($("faceChoice"))
    $("faceChoice").onchange = (e) => go(1, +e.target.value, -1, true);
  if ($("floorChoice"))
    $("floorChoice").onchange = (e) => load(+e.target.value);

  if ($("vertical"))
    $("vertical").onclick = () => verticalTools(state(), commit);
  function updateMarked() {
    if ($("markCount"))
      $("markCount").textContent = marked.size
        ? marked.size + " marcados para copiar."
        : "Marque salas em Ambientes para copiar parte deste andar.";
  }
  updateMarked();
  P.querySelectorAll("[data-room]").forEach(
    (el) =>
      (el.onchange = () => {
        el.checked
          ? marked.add(+el.dataset.room)
          : marked.delete(+el.dataset.room);
        updateMarked();
      }),
  );
  $("stage").classList.toggle("mapping", tab === 4 && map);

  let identity = document.createElement("small");
  identity.textContent = m.nome;
  $("info").prepend(identity);
  if (tab === 0) {
    $("profile").onchange = (e) =>
      edit(
        (r) => {
          r.perfil = e.target.value;
        },
        -1,
        true,
      );
    $("profile").value = kindOf(m);
  } else if (tab === 5) {
    $("label").value = m.nome;
    $("label").onchange = (e) =>
      edit((m) => (m.nome = e.target.value.trim() || "Sala"), j, true);
  }
  document
    .querySelectorAll("[data-a]")
    .forEach((b) => (b.onclick = actions[b.dataset.a]));
  P.querySelectorAll("[data-choice]").forEach(
    (el) => (el.onchange = () => actions[el.dataset.choice](el.value)),
  );
  P.querySelectorAll("[data-f]").forEach(
    (b) =>
      (b.onchange = () => {
        let [key, a, z] = fields[b.dataset.f],
          val = a === undefined ? b.value : rnd(b.valueAsNumber);
        if (a !== undefined && !(val >= a && val <= z)) {
          say("Use um valor entre " + num(a) + " e " + num(z) + ".");
          render(true);
          return;
        }
        edit((m, p, o) => ((tab === 1 ? o || p : m)[key] = val), j, true);
      }),
  );
  let range = $("range");
  if (range) {
    range.oninput = () => {
      let c = structuredClone(m);
      c.paredes[i].aberturas[j].x = +range.value;
      view.build(c, i, j, cut);
      P.querySelectorAll("[data-f]")[2].value = range.value;
    };
    range.onchange = () => edit((_, p, o) => (o.x = +range.value), j, true);
  }
  overlay.style.display = tab === 4 && map ? "block" : "none";
  if (tab === 4) {
    if (map) plan(overlay, rooms, active, place);
    else view.row(levels, floor, active, mode);
    $("info").textContent =
      "P" +
      floor +
      " · " +
      num(rooms.reduce((s, r) => s + area(r), 0)) +
      " m² / " +
      num(levels.flat().reduce((s, r) => s + area(r), 0)) +
      " m²";
  } else view.build(m, tab === 1 ? i : -1, j, cut);
}
function showSurvey() {
  spin(false);
  survey(state(), commit);
}
function showUsage() {
  spin(false);
  usePanel(state(), commit);
}
$("review").onclick = () => {
  spin(false);
  review(state(), {
    commit,
    locate: (k, n) => {
      uiShell.reveal();
      load(k, n);
      go(3);
    },
    energy: showEnergy,
  });
};
function showEnergy() {
  energyPanel(state(), (c) => {
    if (JSON.stringify(c) !== JSON.stringify(clima)) {
      snapshot();
      clima = c;
      render(true);
    }
  });
}
$("estimate").onclick = () => {
  spin(false);
  estimatePanel(state(), {
    go: (action) =>
      action === "energy"
        ? showEnergy()
        : action === "usage"
          ? showUsage()
          : $("review").click(),
    store: (next) => {
      snapshot();
      levels = next.levels;
      clima = next.clima;
      rooms = levels[floor];
      m = rooms[active];
      render(true);
      say("Ajustes salvos no projeto.");
    },
  });
};
$("spin").onclick = () => spin(!moving);
$("home").onclick = () => {
  uiShell.reveal();
  go(0);
};
$("floors").onclick = () => {
  uiShell.reveal();
  floorPart = 0;
  go(4);
};
$("record").onclick = () => {
  uiShell.reveal();
  go(3);
};
$("camera").onclick = () => {
  const items = [
    [
      "Vista frontal",
      "wall",
      () => {
        spin(false);
        view.focus(0);
      },
    ],
    [
      "Planta",
      "base",
      () => {
        spin(false);
        cut = true;
        render(true);
        view.focus(0, true);
      },
    ],
    ["Aproximar", "add", () => view.zoom(1.2)],
    ["Afastar", "minus", () => view.zoom(1 / 1.2)],
  ];
  if (tab !== 4 && m.topo !== roofs[0])
    items.splice(2, 0, [
      cut ? "Ver topo" : "Sem teto",
      "roof",
      () => {
        cut = !cut;
        render(true);
      },
    ]);
  chooser("Câmera", items);
};
$("plus").onclick = () => view.zoom(1.2);
$("minus").onclick = () => view.zoom(1 / 1.2);
function travel(direction) {
  const h = history[direction](state());
  if (!h) return;
  const t = tab,
    f = i;
  queueSave();
  levels = h.levels;
  clima = h.clima;
  load(h.floor, h.active);
  if (t !== 4) go(t, f);
}
$("undo").onclick = () => travel("undo");
$("redo").onclick = () => travel("redo");
window.addEventListener("keydown", (e) => {
  if (
    !document.querySelector("dialog[open]") &&
    !e.target.matches("input,select,textarea") &&
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === "z"
  ) {
    e.preventDefault();
    travel(e.shiftKey ? "redo" : "undo");
  }
});
$("save").onclick = () => {
  let a = document.createElement("a");
  a.download =
    m.nome.replace(/[^a-zA-Z0-9_-]/g, "_") + "-" + Date.now() + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(exportProject(state()), null, 2)], {
      type: "application/json",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  say("Use Abrir para retomar o arquivo JSON.");
};
function projectItems() {
  return [
    [
      "Novo projeto",
      "add",
      () => {
        spin(false);
        $("selectRoom").showModal();
      },
      "Projeto",
      "criar quarto residência sala de aula escritório",
    ],
    [
      "Abrir",
      "open",
      () => $("local").click(),
      "Projeto",
      "importar arquivo JSON",
    ],
    [
      "Salvar",
      "save",
      () => $("save").click(),
      "Projeto",
      "baixar exportar JSON",
    ],
    [
      "Exemplo 3 pisos",
      "stack",
      () => {
        uiShell.reveal();
        floorPart = 0;
        demo();
      },
      "Projeto",
      "modelo edifício",
    ],
  ];
}
$("fileMenu").onclick = () => chooser("Vão 6.2", projectItems());
function find() {
  spin(false);
  const at =
    (t, part = 0) =>
    () => {
      uiShell.reveal();
      go(t);
      P.querySelector('[data-part="' + part + '"]')?.click();
    };
  const tools = [
    [
      "Revisão e ações em lote",
      "check",
      () => $("review").click(),
      "Projeto",
      "pendências copiar perfil numerar",
    ],
    [
      "Pavimento",
      "stack",
      at(4),
      "Projeto",
      "planta prédio corredor adicionar duplicar sala",
    ],
    [
      "Empilhar pavimentos",
      "stack",
      at(4, 1),
      "Projeto",
      "andares só marcados duplicar piso vazio",
    ],
    [
      "EnergyPlus",
      "calc",
      showEnergy,
      "Projeto",
      "simular epjson CSV clima exportar",
    ],
  ];
  if (rooms.length)
    tools.unshift(
      [
        "Vistoria rápida",
        "survey",
        showSurvey,
        "Ambiente",
        "levantamento fonte protegido medidas",
      ],
      [
        "Estimar carga",
        "calc",
        () => $("estimate").click(),
        "Ambiente",
        "climatização cálculo btu potência ganho temperatura",
      ],
      [
        "Uso e zona",
        "users",
        showUsage,
        "Ambiente",
        "horário perfil pessoas iluminação ar externo ventilação exaustão equipamentos ocupação",
      ],
      [
        "Dimensões",
        "cube",
        at(0),
        "Ambiente",
        "largura profundidade altura pé-direito",
      ],
      [
        "Piso, orientação e nome",
        "base",
        at(5),
        "Ambiente",
        "azimute norte renomear material solo",
      ],
      [
        "Paredes e aberturas",
        "wall",
        at(1),
        "Ambiente",
        "porta janela vão livre grelha cobogó telhadinho adicionar",
      ],
      [
        "Elementos da parede",
        "glass",
        at(1, 1),
        "Ambiente",
        "editar aberturas excluir",
      ],
      [
        "Parede · detalhes e proteções",
        "sun",
        at(1, 2),
        "Ambiente",
        "térmica copiar colar brise marquise composição fachada materiais sombreamento",
      ],
      [
        "Cobertura e laje",
        "roof",
        at(2),
        "Ambiente",
        "telha telhado pvc forro teto pavimento acima",
      ],
      ["Ficha", "file", at(3), "Ambiente", "áreas volume relatório"],
    );
  const list = levels.flatMap((rs, k) =>
    rs.map((r, n) => [
      r.nome,
      "cube",
      () => {
        uiShell.reveal();
        load(k, n);
        go(0);
      },
      "Ir para ambiente",
      kindOf(r) + " " + (r.uso?.zona || ""),
      "P" + k + " · nº " + (n + 1) + " · " + num(area(r)) + " m²",
    ]),
  );
  chooser("Buscar", [...tools, ...projectItems(), ...list], true);
}
$("search").onclick = find;
window.addEventListener("keydown", (e) => {
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === "k" &&
    !document.querySelector("dialog[open]")
  ) {
    e.preventDefault();
    find();
  }
});
$("local").onchange = async (e) => {
  try {
    let file = e.target.files[0];
    if (!file) return;
    if (file.size > 50000000) return say("Arquivo acima do limite de 50 MB.");
    const next = readProject(await file.text());
    snapshot();
    levels = next.levels;
    clima = next.clima;
    map = cut = false;
    mode = 0;
    uiShell.set(1);
    floorPart = 0;
    load(next.floor, next.active);
    if (levels.length === 1 && rooms.length === 1) go(0);
    say("Projeto aberto");
  } catch {
    say("Arquivo inválido. Selecione um JSON salvo pelo Vão.");
  } finally {
    e.target.value = "";
  }
};
$("cancel").onclick = () => $("selectRoom").close();
for (let [nome, w, d, h] of [
  ["Sala", 5, 4, 2.8],
  ["Quarto", 3.5, 3, 2.7],
  ["Sala de aula", 8, 7, 3.2],
  ["Laboratório", 9, 6, 3.5],
  ["Escritório", 6, 4, 3],
  ["Biblioteca", 12, 8, 3.5],
]) {
  let b = document.createElement("button");
  b.className = "item";
  b.innerHTML =
    nome + "<small>" + [w, d, h].map(num).join(" × ") + " m</small>";
  b.onclick = () => {
    snapshot();
    m = {
      ...room(w, d, h),
      nome,
      ...(nome === "Sala" ? {} : { perfil: kindOf({ nome }) }),
    };
    rooms = layout([m]);
    levels = [rooms];
    clima = undefined;
    floor = 0;
    active = 0;
    marked.clear();
    map = cut = false;
    mode = 0;
    $("selectRoom").close();
    uiShell.set(1);
    go(0, 0, -1, true);
  };
  $("presets").append(b);
}
try {
  const saved = restore();
  if (saved) {
    levels = saved.levels;
    clima = saved.clima;
    load(saved.floor, saved.active);
    if (levels.length === 1 && rooms.length === 1) go(0);
    badge.textContent = "Rascunho restaurado";
  } else {
    render();
    spin(true);
  }
} catch {
  render();
  spin(true);
  badge.textContent = "Sem recuperação · use Abrir";
}
