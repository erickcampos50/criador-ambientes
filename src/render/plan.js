import { ventilated, isFree } from "../domain/openings.js";
import { area, edges, points, validShape } from "../domain/footprint.js";
import { end } from "../domain/geometry.js";
import { rnd } from "../domain/room.js";
const fmt = (n) => rnd(n).toLocaleString("pt-BR");

function snap(rs, r, k, v, resize) {
  let best = 0.12,
    out = Math.round(v * 10) / 10;
  if (!resize)
    for (const b of rs)
      if (b !== r) {
        const index = k === "x" ? 0 : 1;
        const offsets = new Set(points(r).map((pt) => pt[index]));
        const anchors = new Set(points(b).map((pt) => pt[index] + b[k]));
        for (const anchor of anchors)
          for (const offset of offsets) {
            const p = anchor - offset;
            if (Math.abs(p - v) < best) {
              best = Math.abs(p - v);
              out = p;
            }
          }
      }
  return rnd(out);
}

// Coordinates in SVG are local metres. Positive project Y goes toward the back.
function drawRoom(r, index, active, a) {
  const { largura: w, profundidade: d } = r;
  const size = Math.min(a, w / 4, d / 3),
    show = w > 5 * a && d > 2 * a;
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.dataset.r = index;
  group.setAttribute("transform", "translate(" + r.x + " " + (-r.y - d) + ")");
  const depth = r.base ?? d,
    cy = d - depth / 2;
  group.innerHTML =
    '<polygon points="' +
    points(r)
      .map(([x, y]) => x + "," + (d - y))
      .join(" ") +
    '" fill="' +
    (active ? "#ace5cb" : "#fffdfa") +
    '" stroke="#18564e" stroke-width=".056"/>';
  const add = (tag, attrs) => {
    const elem = document.createElementNS(group.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs))
      elem.setAttribute(key, value);
    group.append(elem);
    return elem;
  };
  const label = (text, y, font) =>
    (add("text", {
      x: w / 2,
      y,
      "text-anchor": "middle",
      "font-size": font,
      fill: "#154b45",
      "font-weight": 600,
    }).textContent = text);
  label(
    show
      ? index +
          1 +
          " · " +
          r.nome.slice(0, Math.max(2, Math.floor((w / size) * 1.48) - 4))
      : index + 1,
    cy + (show ? -0.06 : 0.34) * size,
    size,
  );
  if (show)
    label(
      r.forma ? fmt(area(r)) + " m²" : fmt(w) + " × " + fmt(d) + " m",
      cy + size,
      size * 0.76,
    );
  r.paredes.forEach((p, i) =>
    p.aberturas.forEach((o) => {
      const e = edges(r)[i];
      const point = (t) => [
        e.x + ((e.u - e.x) * t) / e.length,
        d - e.y - ((e.v - e.y) * t) / e.length,
      ];
      const [x1, y1] = point(o.x),
        [x2, y2] = point(o.x + o.largura);
      add("line", {
        x1,
        y1,
        x2,
        y2,
        stroke: ventilated(o)
          ? isFree(o)
            ? "#069568"
            : "#8656ab"
          : o.tipo === "Porta"
            ? "#ba5a25"
            : "#147ca6",
        ...(ventilated(o) ? { "stroke-dasharray": ".14 .08" } : {}),
        "stroke-width": 0.11,
      });
    }),
  );
  if (active) {
    add("circle", {
      cx: w,
      cy: r.forma === "L" ? d - r.base : 0,
      r: a * 0.56,
      fill: "#bc541e",
      stroke: "#fff",
      "stroke-width": 0.04,
    });
    add("circle", {
      cx: w,
      cy: r.forma === "L" ? d - r.base : 0,
      r: a * 1.1,
      fill: "transparent",
    });
  }
  return group;
}
export function plan(el, rs, n, move) {
  const x = Math.min(0, ...rs.map((r) => r.x)),
    y = Math.max(0, ...rs.map((r) => end(r, "y")));
  const w = Math.max(4, ...rs.map((r) => end(r, "x"))) - x,
    h = y - Math.min(0, ...rs.map((r) => r.y));
  const a = Math.max(5, w, h) / 26;
  el.innerHTML =
    '<svg aria-label="Planta do pavimento" style="width:100%;height:100%;touch-action:none" viewBox="' +
    [x - a * 2, -y - a * 2, w + a * 4, h + a * 4].join(" ") +
    '"><defs><pattern id="mesh" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M0 1V0H1" fill="none" stroke="#93b3a9" stroke-width=".025"/></pattern></defs><rect x="' +
    (x - a * 2) +
    '" y="' +
    (-y - a * 2) +
    '" width="' +
    (w + a * 4) +
    '" height="' +
    (h + a * 4) +
    '" fill="url(#mesh)"/></svg>';
  const svg = el.firstChild;
  if (!rs.length) {
    el.innerHTML =
      '<p class="empty">Pavimento vazio · adicione uma sala ou corredor</p>';
    return;
  }
  const groups = rs.map((r, j) => drawRoom(r, j, n === j, a));
  svg.append(...groups, groups[n]);
  let drag = null;
  svg.onpointerdown = (e) => {
    const g = e.target.closest("g");
    if (!g || drag) return;
    const j = +g.dataset.r;
    drag = {
      j,
      g,
      id: e.pointerId,
      resize: e.target.tagName === "circle",
      x: e.clientX,
      y: e.clientY,
      scale: svg.getScreenCTM().a,
    };
    svg.setPointerCapture(e.pointerId);
  };
  function delta(e) {
    const { x, y, scale, resize, j } = drag,
      r = rs[j];
    if (Math.hypot(e.clientX - x, e.clientY - y) < 4) return {};
    const u = snap(
      rs,
      r,
      "x",
      (resize ? r.largura : r.x) + (e.clientX - x) / scale,
      resize,
    );
    const v = snap(
      rs,
      r,
      "y",
      (resize ? r.profundidade : r.y) - (e.clientY - y) / scale,
      resize,
    );
    return resize
      ? { largura: Math.max(1, u), profundidade: Math.max(1, v) }
      : { x: u, y: v };
  }
  svg.onpointermove = (e) => {
    if (e.pointerId !== drag?.id) return;
    const r = { ...rs[drag.j], ...delta(e) };
    if (!validShape(r)) return;
    const g = drawRoom(r, drag.j, true, a);
    drag.g.replaceWith(g);
    drag.g = g;
  };
  svg.onpointerup = (e) => {
    if (e.pointerId !== drag?.id) return;
    const change = delta(e),
      j = drag.j;
    drag = null;
    move(j, change);
  };
  svg.onpointercancel = () => plan(el, rs, n, move);
}
