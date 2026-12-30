// Local coordinates in metres. Counterclockwise contour starts at the front left.
export const names = (r) =>
  r.forma === "L"
    ? ["Frente", "Direita", "Recuo", "Interna", "Fundos", "Esquerda"]
    : r.forma === "U"
      ? [
          "Frente",
          "Direita",
          "Ala D",
          "Interna D",
          "Recuo",
          "Interna E",
          "Ala E",
          "Esquerda",
        ]
      : ["Frente", "Direita", "Fundos", "Esquerda"];
export function points(r) {
  const { largura: w, profundidade: d, base: b, alaE: l, alaD: h } = r;
  const corners = [
    [0, 0],
    [w, 0],
  ];
  if (r.forma === "L") corners.push([w, b], [l, b], [l, d]);
  else if (r.forma === "U")
    corners.push([w, d], [w - h, d], [w - h, b], [l, b], [l, d]);
  else corners.push([w, d]);
  return [...corners, [0, d]];
}
export function edges(r) {
  const pts = points(r);
  return pts.map(([x, y], i) => {
    const [u, v] = pts[(i + 1) % pts.length],
      dir = u > x ? 0 : v > y ? 1 : u < x ? 2 : 3;
    const axis = dir % 2 ? "y" : "x";
    const a = x + (r.x ?? 0),
      b = y + (r.y ?? 0),
      length = Math.abs(u - x) + Math.abs(v - y);
    const start = dir % 2 ? b : a,
      sign = dir < 2 ? 1 : -1;
    return {
      dir,
      x,
      y,
      u,
      v,
      axis,
      sign,
      start,
      length,
      low: Math.min(start, start + sign * length),
      fixed: dir % 2 ? a : b,
    };
  });
}
export function validShape(r) {
  if (r.forma === undefined) return true;
  const span = (v) => Number.isFinite(v) && v >= 0.3;
  return (
    ["L", "U"].includes(r.forma) &&
    span(r.base) &&
    span(r.profundidade - r.base + 1e-8) &&
    span(r.alaE) &&
    (r.forma !== "U" || span(r.alaD)) &&
    span(r.largura - r.alaE - (r.forma === "U" ? r.alaD : 0) + 1e-8)
  );
}
// Non-overlapping strips of the same polygon, used for intersection and volume.
export function strips(r) {
  const {
    x = 0,
    y = 0,
    largura: w,
    profundidade: d,
    base: b,
    alaE: l,
    alaD: h,
  } = r;
  const rect = (x, y, largura, profundidade) => ({
    x,
    y,
    largura,
    profundidade,
  });
  if (!r.forma) return [rect(x, y, w, d)];
  const list = [rect(x, y, w, b), rect(x, y + b, l, d - b)];
  if (r.forma === "U") list.push(rect(x + w - h, y + b, h, d - b));
  return list;
}
export const area = (r) =>
  strips(r).reduce((s, b) => s + b.largura * b.profundidade, 0);

export function recess(r, f) {
  if (
    (r.forma === "L" && [2, 3].includes(f)) ||
    (r.forma === "U" && [3, 4, 5].includes(f))
  ) {
    return {
      x: r.x + r.alaE,
      y: r.y + r.base,
      largura: r.largura - r.alaE - (r.forma === "U" ? r.alaD : 0),
      profundidade: r.profundidade - r.base,
    };
  }
}
