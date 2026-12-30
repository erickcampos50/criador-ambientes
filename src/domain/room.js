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
  if (gap < 0.4) return null;
  let janela = k === "Janela",
    b = Math.min(gap, janela ? 1.5 : 0.9);
  return {
    tipo: k,
    x: rnd(x + (gap - b) / 2),
    largura: b,
    altura: janela ? 1.1 : 2.1,
    peitoril: janela ? 1 : 0,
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
            ["Janela", "Porta"].includes(a.tipo) &&
            num(a.x, 0.05, len(m, i)) &&
            a.x + a.largura <= len(m, i) - 0.04999 &&
            num(a.altura, 0.2, m.altura) &&
            num(a.largura, 0.2, len(m, i)) &&
            num(a.peitoril, 0, m.altura) &&
            a.peitoril + a.altura <= m.altura - 0.09999 &&
            (a.tipo === "Janela" || a.peitoril === 0) &&
            p.aberturas.every(
              (b, k) =>
                (b && j === k) ||
                b?.x >= a.x + a.largura + 0.04999 ||
                a.x >= b?.x + b?.largura + 0.04999,
            ),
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
        opaca_m2: rnd(bruta - vaos),
      };
    }),
  };
}
