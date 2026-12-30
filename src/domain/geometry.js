export function layout(rs) {
  let x = 0;
  for (let r of rs) {
    r.x ??= x;
    r.y ??= 0;
    x = r.x + r.largura;
  }
  return rs;
}
export const end = (r, k) => r[k] + r[k === "x" ? "largura" : "profundidade"];
export function overlap(a, b, k) {
  return (
    Math.round(1000 * (Math.min(end(a, k), end(b, k)) - Math.max(a[k], b[k]))) /
    1000
  );
}
export function contacts(rs) {
  let edges = [];
  rs.forEach((a, i) =>
    rs.forEach((b, j) => {
      if (j <= i) return;
      for (let [k, l, f] of [
        ["x", "y", 1],
        ["y", "x", 2],
      ]) {
        let w = overlap(a, b, l);
        if (w <= 0) continue;
        let side =
          Math.abs(end(a, k) - b[k]) < 0.0001
            ? f
            : Math.abs(end(b, k) - a[k]) < 0.0001
              ? (f + 2) % 4
              : -1;
        if (side >= 0)
          edges.push({
            a: i,
            b: j,
            face: side,
            inicio: Math.max(a[l], b[l]),
            comprimento: w,
            area: w * Math.min(a.altura, b.altura),
          });
      }
    }),
  );
  return edges;
}
export function push(rs, n) {
  let done = [rs[n]];
  for (let b of rs)
    if (b !== rs[n]) {
      for (let a of done)
        if (overlap(a, b, "x") > 0 && overlap(a, b, "y") > 0) {
          let choices = ["x", "y"].flatMap((k) =>
            [
              Math.max(...done.map((r) => end(r, k))),
              Math.min(...done.map((r) => r[k])) - (end(b, k) - b[k]),
            ].map((v) => [k, v, Math.abs(v - b[k])]),
          );
          for (let k of ["x", "y"])
            for (let v of [end(a, k), a[k] - (end(b, k) - b[k])]) {
              let c = { ...b, [k]: v };
              if (
                done.every(
                  (r) => overlap(r, c, "x") <= 0 || overlap(r, c, "y") <= 0,
                )
              )
                choices.push([k, v, Math.abs(v - b[k])]);
            }
          let [k, v] = choices.sort((u, v) => u[2] - v[2])[0];
          b[k] = +v.toFixed(3);
        }
      done.push(b);
    }
}

// O início de um vão é medido da esquerda de quem olha a fachada de fora.
// Nos fundos e à esquerda, o eixo local corre contra o eixo da planta.
export function segments(rs, index, face, edges = contacts(rs)) {
  const r = rs[index],
    axis = face % 2 ? "y" : "x";
  const parts = [];
  for (const e of edges) {
    let first = e.a === index;
    if (!first && e.b !== index) continue;
    if ((first ? e.face : (e.face + 2) % 4) !== face) continue;
    let other = first ? e.b : e.a;
    let from =
      face < 2 ? e.inicio - r[axis] : end(r, axis) - e.inicio - e.comprimento;
    let until = from + e.comprimento;
    let openings = [];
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
  const edges = contacts(rs);
  const area = rs.reduce((s, r) => s + r.largura * r.profundidade, 0);
  const div = edges.reduce((s, e) => s + e.area, 0);
  return {
    area,
    volume: rs.reduce((s, r) => s + r.largura * r.profundidade * r.altura, 0),
    divisorias: div,
    perimetroBruto_m2:
      rs.reduce((s, r) => s + 2 * r.altura * (r.largura + r.profundidade), 0) -
      2 * div,
  };
}
export function projection(a, b) {
  return Math.max(0, overlap(a, b, "x")) * Math.max(0, overlap(a, b, "y"));
}
export function describe(levels) {
  return levels.map((rs, k) => ({
    ...totals(rs),
    paredes: contacts(rs),
    sobreposicoes: rs.map((a) =>
      (levels[k + 1] || []).map((b) => projection(a, b)),
    ),
  }));
}
