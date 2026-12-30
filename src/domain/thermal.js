import { ventilated } from "./openings.js";
export function layer(nome = "Material", mm = 20, k = 1, rho = 1800, cp = 900) {
  return {
    nome,
    mm,
    k,
    rho,
    cp,
    modo: "Maciça",
    R: 0.15,
    solar: 0.6,
    termica: 0.9,
    visivel: 0.6,
    rugosidade: "MediumRough",
  };
}
export function start(tipo) {
  return {
    modelo: tipo === "Janela" ? "Vidro" : "Camadas",
    origem: "Exemplo",
    fonte: "",
    U: tipo === "Janela" ? 5.7 : 2,
    SHGC: 0.75,
    TV: 0.8,
    escopo: "Conjunto com caixilho",
    Rse: 0.04,
    Rsi: 0.13,
    camadas:
      tipo === "Piso"
        ? [
            layer("Laje", 100, 1.75, 2300, 900),
            layer("Contrapiso", 30, 1.15, 2000, 1000),
          ]
        : tipo === "Cobertura"
          ? [
              layer("Telha", 6, 0.65, 1700, 840),
              { ...layer("Câmara de ar"), modo: "Só resistência" },
              layer("Forro", 8, 0.2, 900, 1000),
            ]
          : tipo === "Porta"
            ? [layer("Madeira", 35, 0.15, 600, 1600)]
            : [
                layer("Reboco externo"),
                layer("Núcleo equivalente", 140, 0.7, 1200, 850),
                layer("Reboco interno"),
              ],
  };
}
export function result(d, A) {
  let R = 0,
    C = 0,
    incomplete = false;
  if (d.modelo === "Camadas") {
    R = d.Rse + d.Rsi;
    for (let l of d.camadas)
      if (l.modo === "Maciça") {
        R += l.mm / 1000 / l.k;
        C += (l.mm * l.rho * l.cp) / 1e6;
      } else {
        R += l.R;
        incomplete = true;
      }
  }
  let U = R ? 1 / R : d.U;
  return { U, UA: U * A, R, C, incomplete };
}

export const origins = [
  "Exemplo",
  "Estimativa",
  "Ficha técnica",
  "Ensaio",
  "Referência bibliográfica",
];
const range = (x, min, max = 1e7) => Number.isFinite(x) && x >= min && x <= max;
export function validThermal(t, type) {
  if (t === undefined) return true;
  if (ventilated({ tipo: type })) return false;
  if (
    !t ||
    !origins.includes(t.origem) ||
    typeof t.fonte !== "string" ||
    (t.origem !== "Exemplo" && !t.fonte.trim())
  )
    return false;
  if (
    (type === "Janela" && t.modelo !== "Vidro") ||
    (!["Janela", "Porta"].includes(type) && t.modelo === "Vidro")
  )
    return false;
  if (!["Camadas", "Vidro", "U global"].includes(t.modelo)) return false;
  if (
    !range(t.U, 0.001, 100) ||
    !range(t.SHGC, 0.001, 1) ||
    !range(t.TV, 0, 1) ||
    !range(t.Rse, 0) ||
    !range(t.Rsi, 0)
  )
    return false;
  return (
    Array.isArray(t.camadas) &&
    t.camadas.length > 0 &&
    t.camadas.every(
      (l) =>
        l &&
        typeof l.nome === "string" &&
        ["Maciça", "Só resistência"].includes(l.modo) &&
        range(l.mm, 0.001) &&
        range(l.k, 0.00001) &&
        range(l.rho, 0.001) &&
        range(l.cp, 0.001) &&
        range(l.R, 0.00001) &&
        ["solar", "termica", "visivel"].every((k) => range(l[k], 0, 1)),
    )
  );
}
