// Starting dimensions in metres, ordered by width, height and sill.
export const openingTypes = {
  Janela: [1.5, 1.1, 1],
  Porta: [0.9, 2.1, 0],
  "Vão livre": [1.5, 2.1, 0],
  Grelha: [0.8, 0.4, 1.8],
  Cobogó: [1.2, 1.2, 0.9],
};
export const isFree = (o) => o?.tipo === "Vão livre";
export const porous = (o) => o?.tipo === "Grelha" || o?.tipo === "Cobogó";
export const ventilated = (o) => isFree(o) || porous(o);
export function openArea(o) {
  return ventilated(o)
    ? o.largura * o.altura * (isFree(o) ? 1 : o.livrePct / 100)
    : 0;
}
export function fits(o, x, length, height) {
  const side = isFree(o) ? 0 : 0.05,
    top = isFree(o) ? 0 : 0.1;
  return (
    x >= side &&
    x + o.largura <= length - side + 1e-5 &&
    o.peitoril + o.altura <= height - top + 1e-5
  );
}
export function validType(o) {
  return (
    Object.hasOwn(openingTypes, o.tipo) &&
    typeof o.tipo === "string" &&
    (!ventilated(o) || o.termica === undefined) &&
    (porous(o)
      ? Number.isFinite(o.livrePct) && o.livrePct > 0 && o.livrePct <= 100
      : o.livrePct === undefined)
  );
}

// Two openings may share a horizontal projection if their vertical spans clear.
export function separateHeight(a, b) {
  return (
    a.peitoril >= b.peitoril + b.altura + 0.04999 ||
    b.peitoril >= a.peitoril + a.altura + 0.04999
  );
}
export function intersects(a, b) {
  return (
    !separateHeight(a, b) &&
    a.x < b.x + b.largura + 0.04999 &&
    b.x < a.x + a.largura + 0.04999
  );
}
// Partition a wall into non-overlapping strips for rendering and QA.
export function opaque(l, h, openings, pad = 0) {
  const cuts = [
    ...new Set([
      -pad,
      l + pad,
      ...openings.flatMap((o) => [o.x, o.x + o.largura]),
    ]),
  ].sort((a, b) => a - b);
  const list = [];
  for (let i = 1; i < cuts.length; i++) {
    const x = cuts[i - 1],
      width = cuts[i] - x;
    let y = 0;
    for (const o of openings
      .filter((o) => o.x < cuts[i] && o.x + o.largura > x)
      .sort((a, b) => a.peitoril - b.peitoril)) {
      if (o.peitoril > y) list.push([x, width, y, o.peitoril - y]);
      y = o.peitoril + o.altura;
    }
    if (h > y) list.push([x, width, y, h - y]);
  }
  return list;
}
