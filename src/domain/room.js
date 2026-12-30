import {
  intersects,
  openingTypes,
  porous,
  openArea,
  validType,
  fits,
} from "./openings.js";
import { area, edges, names, validShape } from "./footprint.js";
export const faces = ["Frente", "Direita", "Fundos", "Esquerda"];
export function room(w = 5, d = 4, h = 2.8) {
  return {
    formato: "Sala/1",
    unidade: "m",
    largura: w,
    profundidade: d,
    altura: h,
    azimute: 0,
    topo: "Em aberto",
    piso: "A confirmar",
    paredes: faces.map((nome) => ({
      nome,
      contato: "A confirmar",
      aberturas: [],
      avanco: 0,
    })),
  };
}
export const len = (m, i) => edges(m)[i].length;
export function polygon(forma, altura = 2.8) {
  const r = {
    ...room(6, 6, altura),
    forma,
    base: 3,
    alaE: 2,
    ...(forma === "U" ? { alaD: 2 } : {}),
  };
  r.paredes = names(r).map((nome) => ({
    nome,
    contato: "A confirmar",
    aberturas: [],
    avanco: 0,
  }));
  return r;
}
export const rnd = (x) => Math.round(x * 1000) / 1000;
export function space(m, i, k) {
  let left = 0.12,
    w = len(m, i),
    p = m.paredes[i],
    gap = 0,
    x;
  for (let a of [...p.aberturas, { x: w, largura: 0 }].sort(
    (a, b) => a.x - b.x,
  )) {
    let g = rnd(a.x - 0.12 - left);
    if (g > gap) {
      gap = g;
      x = left;
    }
    left = a.x + a.largura + 0.12;
  }
  if (k === "Vão livre" && !p.aberturas.length) {
    gap = rnd(w);
    x = 0;
  }
  if (gap < (k === "Vão livre" ? 0.2 : 0.4)) {
    const [width, high, base] = openingTypes[k];
    const o = {
      tipo: k,
      largura: Math.min(width, rnd(w - 0.1)),
      altura: high,
      peitoril: base,
      x: 0.05,
      ...(porous({ tipo: k }) ? { livrePct: 50 } : {}),
    };
    const ys =
      k === "Porta"
        ? [0]
        : [
            base,
            0,
            ...p.aberturas.flatMap((a) => [
              rnd(a.peitoril + a.altura + 0.05),
              rnd(a.peitoril - high - 0.05),
            ]),
          ];
    for (const y of ys)
      for (const x of [
        0.05,
        ...p.aberturas.flatMap((a) => [a.x, rnd(a.x + a.largura + 0.05)]),
      ]) {
        o.x = x;
        o.peitoril = y;
        if (
          y >= 0 &&
          fits(o, x, w, m.altura) &&
          p.aberturas.every((a) => !intersects(a, o))
        )
          return o;
      }
    return null;
  }
  const [width, altura, peitoril] = openingTypes[k];
  const b = Math.min(gap, width);
  return {
    tipo: k,
    x: rnd(x + (gap - b) / 2),
    largura: b,
    altura,
    peitoril,
    ...(porous({ tipo: k }) ? { livrePct: 50 } : {}),
  };
}
export function valid(m) {
  const num = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
  return (
    !!m &&
    Array.isArray(m.paredes) &&
    m.formato === "Sala/1" &&
    num(m.largura, 1, 60) &&
    num(m.profundidade, 1, 60) &&
    num(m.altura, 2.4, 8) &&
    num(m.azimute, 0, 359.99) &&
    validShape(m) &&
    m.paredes.length === names(m).length &&
    m.paredes.every(
      (p, i) =>
        p &&
        Array.isArray(p.aberturas) &&
        num(p.avanco, 0, 4) &&
        p.aberturas.every(
          (a, j) =>
            a &&
            validType(a) &&
            num(a.x, 0, len(m, i)) &&
            fits(a, a.x, len(m, i), m.altura) &&
            num(a.altura, 0.2, m.altura) &&
            num(a.largura, 0.2, len(m, i)) &&
            num(a.peitoril, 0, m.altura) &&
            (a.tipo !== "Porta" || a.peitoril === 0) &&
            p.aberturas.every((b, k) => b && (j === k || !intersects(a, b))),
        ),
    )
  );
}
export function metrics(m) {
  let actual = area(m);
  return {
    piso_m2: rnd(actual),
    volume_m3: rnd(actual * m.altura),
    faces: m.paredes.map((p, i) => {
      let bruta = len(m, i) * m.altura,
        vaos = p.aberturas.reduce((s, a) => s + a.largura * a.altura, 0);
      return {
        nome: names(m)[i],
        azimute: rnd((m.azimute + 270 * edges(m)[i].dir) % 360),
        bruta_m2: rnd(bruta),
        vaos_m2: rnd(vaos),
        livre_m2: rnd(p.aberturas.reduce((s, o) => s + openArea(o), 0)),
        opaca_m2: rnd(bruta - vaos),
      };
    }),
  };
}
