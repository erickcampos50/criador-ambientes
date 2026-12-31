import { esc } from "./survey.js";
const paths = {
  minus: "M5 12h14",
  cube: "M3 7 12 2l9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10",
  stack: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  check: "M9 5H5v16h14V5h-4M9 3h6v4H9zM8 14l3 3 5-6",
  calc: "M5 2h14v20H5zM8 7h8M9 12h1m4 0h1M9 17h1m4 0h1",
  file: "M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h6",
  left: "m14 5-7 7 7 7",
  right: "m10 5 7 7-7 7",
  down: "m5 9 7 7 7-7",
  up: "m5 15 7-7 7 7",
  save: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  open: "M2 18V5h8l2 3h8v4M3 19l3-7h16l-3 7z",
  add: "M12 4v16M4 12h16",
  search: "M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Zm-2 6 5 5",
  undo: "M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3",
  redo: "m16 4 5 5-5 5M21 9H10a6 6 0 0 0 0 12h3",
  camera: "M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  spin: "M8 4 3 9l5 5M3 9c3-6 16-6 18 1 2 7-7 10-15 8",
  pause: "M8 5v14M16 5v14",
  wall: "M2 4h20v16H2zM2 9h20M2 15h20M12 4v5M12 15v5M7 9v6M17 9v6",
  roof: "m2 13 10-9 10 9M5 11v9h14v-9M8 16h8",
  base: "m2 13 10-6 10 6-10 6zM7 10l10 6M7 16l10-6",
  users:
    "M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20v-2c0-5 15-5 15 0v2m0-16q6 4 0 8m2 3q3 1 3 5",
  survey: "M3 6h18v12H3zM7 6v6m5-6v4m5-4v6",
  glass: "M3 4h18v15H3zM12 4v15M1 21h22",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  close: "M5 5l14 14M5 19 19 5",
  edit: "m4 15 12-12 5 5L9 20l-6 1zM13 6l5 5",
};
export const icon = (id, size = 21) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="' +
  paths[id] +
  '"/></svg>';
const $ = (id) => document.getElementById(id);
export function workspace(back) {
  document
    .querySelectorAll("[data-icon]")
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  const root = document.querySelector("main"),
    panel = $("panel");
  let position = 1,
    drag;
  const mobile = matchMedia(
    "(max-width:760px) and (orientation:portrait), (max-width:560px)",
  );
  function set(value) {
    position = Math.min(2, Math.max(0, value));
    root.dataset.size = position;
    root.style.removeProperty("--split");
    panel.inert = mobile.matches && position === 0;
    $("sizeDown").hidden = position === 0;
    $("sizeUp").hidden = position === 2;
    $("sizeUp").setAttribute(
      "aria-label",
      position ? "Expandir painel" : "Restaurar painel",
    );
    $("sizeDown").setAttribute(
      "aria-label",
      position === 2 ? "Restaurar painel" : "Recolher painel",
    );
  }
  function reveal() {
    if (position === 0) set(1);
  }
  mobile.addEventListener("change", () => set(1));
  $("sizeUp").onclick = () => set(position + 1);
  $("sizeDown").onclick = () => set(position - 1);
  $("upLevel").onclick = () => {
    reveal();
    back();
  };
  set(1);
  // A short swipe moves exactly one stop. Longer drags can span both.
  for (const el of [$("grip"), $("heading")]) {
    el.onpointerdown = (e) => {
      if (!mobile.matches || !e.isPrimary || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, y: e.clientY, start: $("stage").clientHeight };
    };
    el.onpointermove = (e) => {
      if (drag?.id !== e.pointerId) return;
      const top = drag.start + e.clientY - drag.y;
      root.style.setProperty(
        "--split",
        Math.max(100, Math.min(root.clientHeight - 124, top)) + "px",
      );
    };
    el.onpointerup = (e) => {
      if (drag?.id !== e.pointerId) return;
      const dy = drag.y - e.clientY;
      drag = null;
      if (Math.abs(dy) > 22)
        set(
          position +
            Math.sign(dy) * (Math.abs(dy) > root.clientHeight * 0.48 ? 2 : 1),
        );
      else set(position === 1 ? 2 : 1);
    };
    el.onpointercancel = () => {
      drag = null;
      set(position);
    };
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
    if (document.activeElement?.matches("input,select,textarea"))
      document.activeElement.blur();
    else if (mobile.matches && position !== 1) set(1);
    else back();
  });
  return {
    reveal,
    set,
    heading(title, sub, tab) {
      $("upLevel").hidden = tab === 0 || tab === 4;
      $("heading").innerHTML =
        "<b>" + esc(title) + "</b><small>" + esc(sub) + "</small>";
      $("record").hidden = tab === 3 || tab === 4;
      $("home").setAttribute("aria-pressed", tab !== 4);
      $("floors").setAttribute("aria-pressed", tab === 4);
      $("home").classList.toggle("selected", tab !== 4);
      $("floors").classList.toggle("selected", tab === 4);
    },
  };
}

export function sections(items, active, group) {
  return (
    '<div class="segments" role="group" aria-label="' +
    group +
    '">' +
    items
      .map(
        ([title], i) =>
          '<button data-part="' +
          i +
          '" aria-pressed="' +
          (i === active) +
          '">' +
          title +
          "</button>",
      )
      .join("") +
    "</div>" +
    items
      .map(
        ([, body], i) =>
          '<section data-section="' +
          i +
          '" ' +
          (i === active ? "" : "hidden") +
          ">" +
          body +
          "</section>",
      )
      .join("")
  );
}
export function bindSections(panel, onChange) {
  for (const el of panel.querySelectorAll("[data-part]"))
    el.onclick = () => {
      const n = el.dataset.part;
      panel
        .querySelectorAll("[data-section]")
        .forEach((a) => (a.hidden = a.dataset.section !== n));
      panel
        .querySelectorAll("[data-part]")
        .forEach((a) => a.setAttribute("aria-pressed", a.dataset.part === n));
      onChange(+n);
      panel.scrollTop = 0;
    };
}

export const fold = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export function chooser(title, items, searchable = false) {
  const dlg = document.createElement("dialog");
  dlg.className = "picker";
  dlg.innerHTML =
    '<div class="sheet-title"><h2>' +
    esc(title) +
    '</h2><button aria-label="Fechar">' +
    icon("close") +
    "</button></div>" +
    (searchable
      ? '<input aria-label="Buscar" placeholder="Ex. janela, laje, sala 203…" type="search" enterkeyhint="search">'
      : "") +
    "<section></section>";
  document.body.append(dlg);
  dlg.onclose = () => dlg.remove();
  dlg.querySelector("button").onclick = () => dlg.close();
  const list = dlg.querySelector("section"),
    field = dlg.querySelector("input");
  function filter() {
    let group = "",
      words = fold(field?.value || "")
        .trim()
        .split(/\s+/);
    list.replaceChildren();
    for (const [
      label,
      image,
      action,
      type = "",
      aliases = "",
      hint = "",
    ] of items) {
      const corpus = fold([label, type, aliases, hint].join(" "));
      if (!words.every((word) => corpus.includes(word))) continue;
      if (group !== type) {
        group = type;
        const h = document.createElement("h3");
        h.textContent = type;
        list.append(h);
      }
      const button = document.createElement("button");
      button.innerHTML =
        icon(image) +
        "<span>" +
        esc(label) +
        (hint ? "<small>" + esc(hint) + "</small>" : "") +
        "</span>" +
        icon("right", 15);
      button.onclick = () => {
        dlg.close();
        action();
      };
      list.append(button);
    }
    if (!list.children.length)
      list.textContent = "Nenhum resultado. Tente outro nome ou comando.";
    list.scrollTop = 0;
  }
  if (field) field.oninput = filter;
  filter();
  dlg.onkeydown = (e) => {
    if (e.key === "Enter" && e.target === field) {
      e.preventDefault();
      list.querySelector("button")?.click();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const buttons = [...list.querySelectorAll("button")],
        index = buttons.indexOf(e.target);
      const next =
        e.key === "ArrowDown"
          ? Math.min(index + 1, buttons.length - 1)
          : index - 1;
      (buttons[next] || field)?.focus();
    }
  };
  dlg.showModal();
  field?.focus();
}
