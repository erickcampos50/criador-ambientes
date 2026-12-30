import { openArea } from "./openings.js";
import { edges, strips, area } from "./footprint.js";
const round = (v) => Math.round(v * 1000) / 1000;
export function layout(rs) {
  let x = 0;
  for (const r of rs) {
    r.x ??= x;
    r.y ??= 0;
    x = r.x + r.largura;
  }
  return rs;
}
export const end = (r, k) => r[k] + r[k === "x" ? "largura" : "profundidade"];
export function overlap(a, b, k) {
  return round(Math.min(end(a, k), end(b, k)) - Math.max(a[k], b[k]));
}
export function projection(a, b) {
  if (overlap(a, b, "x") <= 0 || overlap(a, b, "y") <= 0) return 0;
  let result = 0;
  for (const u of strips(a))
    for (const v of strips(b))
      result +=
        Math.max(0, overlap(u, v, "x")) * Math.max(0, overlap(u, v, "y"));
  return result;
}
export function contacts(rs) {
  const walls = rs.map(edges),
    out = [];
  rs.forEach((a, i) => {
    for (let j = i + 1; j < rs.length; j++) {
      const b = rs[j];
      if (overlap(a, b, "x") < 0 || overlap(a, b, "y") < 0) continue;
      walls[i].forEach((u, face) =>
        walls[j].forEach((v, oposta) => {
          if ((u.dir + 2) % 4 !== v.dir || Math.abs(u.fixed - v.fixed) > 0.0001)
            return;
          const inicio = Math.max(u.low, v.low),
            comprimento = round(
              Math.min(u.low + u.length, v.low + v.length) - inicio,
            );
          if (comprimento > 0)
            out.push({
              a: i,
              b: j,
              face,
              oposta,
              inicio,
              comprimento,
              area: comprimento * Math.min(a.altura, b.altura),
            });
        }),
      );
    }
  });
  return out;
}
export function interval(e, wall) {
  const from = round(
    wall.sign === 1
      ? e.inicio - wall.start
      : wall.start - e.inicio - e.comprimento,
  );
  return { from, until: round(from + e.comprimento) };
}
export function segments(rs, index, face, links = contacts(rs)) {
  const r = rs[index],
    wall = edges(r)[face],
    parts = [];
  for (const e of links) {
    const first = e.a === index;
    if ((!first && e.b !== index) || (first ? e.face : e.oposta) !== face)
      continue;
    const other = first ? e.b : e.a,
      { from, until } = interval(e, wall),
      openings = [];
    r.paredes[face].aberturas.forEach((o, n) => {
      if (
        o.peitoril < rs[other].altura &&
        Math.min(o.x + o.largura, until) - Math.max(o.x, from) > 0.0001
      )
        openings.push(n + 1);
    });
    parts.push({ other, from, until, area: e.area, openings });
  }
  return parts.sort((a, b) => a.from - b.from);
}
export function totals(rs) {
  const div = contacts(rs).reduce((s, e) => s + e.area, 0);
  return {
    area: rs.reduce((s, r) => s + area(r), 0),
    volume: rs.reduce((s, r) => s + area(r) * r.altura, 0),
    divisorias: div,
    perimetroBruto_m2:
      rs.reduce(
        (s, r) => s + edges(r).reduce((a, w) => a + w.length * r.altura, 0),
        0,
      ) -
      2 * div,
  };
}
export function describe(levels) {
  return levels.map((rs, k) => ({
    ...totals(rs),
    areaLivre_m2: round(
      rs.reduce(
        (sum, r) =>
          sum +
          r.paredes.reduce(
            (s, p) =>
              s +
              p.aberturas.reduce(
                (a, o) => a + (o.espelho ? 0 : openArea(o)),
                0,
              ),
            0,
          ),
        0,
      ),
    ),
    paredes: contacts(rs),
    sobreposicoes: rs.map((r) =>
      (levels[k + 1] || []).map((b) => projection(r, b)),
    ),
  }));
}

// Only move colliding neighbours. Try every flush position on both axes,
// including the inside of a recess. Stable tie breaking keeps a row aligned.
export function push(rs, n) {
  const pending = rs.filter((_, j) => j !== n),
    done = [rs[n]];
  while (pending.length) {
    const idx = pending.findIndex((r) =>
      done.some((a) => projection(r, a) > 0),
    );
    if (idx < 0) break;
    const [r] = pending.splice(idx, 1);
    let best = Infinity,
      position = null;
    for (const axis of ["x", "y"]) {
      const offsets = new Set();
      for (const a of done)
        for (const u of strips(a))
          for (const v of strips(r)) {
            offsets.add(round(end(u, axis) - v[axis]));
            offsets.add(round(u[axis] - end(v, axis)));
          }
      for (const delta of offsets) {
        if (!delta || Math.abs(delta) >= best) continue;
        const candidate = { ...r, [axis]: round(r[axis] + delta) };
        if (done.every((d) => projection(d, candidate) === 0)) {
          best = Math.abs(delta);
          position = candidate;
        }
      }
    }
    if (!position) throw Error("Não foi possível resolver a interferência.");
    Object.assign(r, position);
    done.push(r);
  }
}
