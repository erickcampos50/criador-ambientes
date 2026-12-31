import { estimatePanel } from "./ui/estimate.js";
import { climate } from "./domain/energy.js";
import { kindOf, profileNames, resolveUse } from "./domain/defaults.js";
import { survey, usePanel } from "./ui/survey.js";
import { review, verticalTools, verticalInfo } from "./ui/review.js";
import { changeReport, inspect, surface, batch, id } from "./domain/review.js";
import { energyPanel } from "./ui/energy.js";
import { roofPanel } from "./ui/roof.js";
import { persist, restore } from "./storage.js";
import { area, edges, recess } from "./domain/footprint.js";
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
  if (t === 2 && !a.length) return say("Selecione ambientes na lista abaixo.");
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
      if (f === -3) return load(z, k);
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
  $("spin").textContent = b ? "Ⅱ Pausar" : "↻ Girar";
  $("spin").className = b ? "on" : "";
}
function go(t, f = i, k = -1, focus = false) {
  if (!rooms.length) t = 4;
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
      '<button id="' +
      id +
      '" class="' +
      c +
      '" data-a="' +
      (actions.push(fn) - 1) +
      '">' +
      s +
      "</button>"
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
    title = (t) => "<h2>" + t + "</h2>",
    note = (v) => "<p>" + v + "</p>";
  const ui = { btn, field, options, row, note, title },
    ctx = { m, i, j, q, levels, floor, rooms, active };
  const tabs = ["Sala", "Paredes", "Cobertura", "Ficha", "Pavimento"];
  const tabMarkup = tabs
    .map((t, n) => btn(t, () => go(n), tab === n ? "active" : ""))
    .join("");
  if (!keep) $("tabs").innerHTML = tabMarkup;
  $("info").innerHTML =
    num(q.piso_m2) +
    " m² &nbsp;·&nbsp; " +
    num(q.volume_m3) +
    " m³<small>" +
    [m.largura, m.profundidade, m.altura].map(num).join(" × ") +
    " m</small>";
  $("cut").textContent = cut ? "Ver topo" : "Sem teto";
  $("cut").style.display = m.topo === roofs[0] ? "none" : "";
  $("undo").disabled = !history.canUndo;
  $("redo").disabled = !history.canRedo;
  if (tab === 0) {
    const below = surface(levels, floor, active, false);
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
      '</select></label><button id="new">＋ Novo projeto</button></div>' +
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
      '<div class="row entry">' +
      btn("Vistoria rápida", showSurvey, "", "quick") +
      btn("Uso e zona", showUsage, "", "usage") +
      "</div>" +
      '<p class="helper">' +
      (missing.length
        ? "Preencha os dados específicos em Uso e zona."
        : (fallback.length ? "Com padrões" : "Informado") +
          " · " +
          u.pessoas +
          " pess. · " +
          num(u.luz + u.equip) +
          " W de luz e equipamentos") +
      "</p>" +
      '<details id="baseOptions"><summary>Piso, orientação e nome</summary>' +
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
    s +=
      '<label>Nome do ambiente<input type="text" maxlength="120" id="label"></label></details><p class="helper">Toque em uma parede no 3D para inserir uma janela, porta ou vão livre.</p>';
  } else if (tab === 4) {
    s = floorPanel(
      { btn, row, note },
      { rooms, floor, active, levels, map, mode, marked },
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
    s = wallPanel(ui, ctx, {
      edit,
      go,
      add,
      insert,
      facade: view.facade,
      clipboard,
      say,
    });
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
          return;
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
  $("review").textContent = urgent ? "Revisão · " + urgent : "Revisão";
  $("estimate").disabled = !rooms.length;
  $("estimate").title = rooms.length
    ? "Estimar apenas " + m.nome
    : "Adicione um ambiente";
  $("estimate").lastChild.textContent =
    tab === 4 && rooms.length ? "Estimar nº " + (active + 1) : "Estimar carga";
  if (keep && $("baseOptions")?.open)
    s = s.replace(
      '<details id="baseOptions">',
      '<details id="baseOptions" open>',
    );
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
  if ($("vertical"))
    $("vertical").onclick = () => verticalTools(state(), commit);
  P.querySelectorAll("[data-room]").forEach(
    (el) =>
      (el.onchange = () =>
        el.checked
          ? marked.add(+el.dataset.room)
          : marked.delete(+el.dataset.room)),
  );
  const current = P.querySelector(".floors .on");
  if (current)
    current.parentElement.scrollLeft =
      current.offsetLeft - current.parentElement.offsetLeft - 75;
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
    $("new").onclick = () => $("selectRoom").showModal();
    $("label").value = m.nome;
    $("label").onchange = (e) =>
      edit((m) => (m.nome = e.target.value.trim() || "Sala"), j, true);
  }
  document
    .querySelectorAll("[data-a]")
    .forEach((b) => (b.onclick = actions[b.dataset.a]));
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
    $("cut").style.display = "none";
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
$("front").onclick = () => {
  spin(false);
  view.focus(0);
};
$("top").onclick = () => {
  spin(false);
  cut = true;
  render(true);
  view.focus(0, true);
};
$("cut").onclick = () => {
  cut = !cut;
  render(true);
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
$("open").onclick = () => $("local").click();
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
