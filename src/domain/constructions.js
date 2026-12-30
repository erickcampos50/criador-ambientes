import { start, layer } from "./thermal.js";

// Editable examples for data entry. Only saved on explicitly applying the form.
const air = () => ({ ...layer("Câmara de ar"), modo: "Só resistência" });
const gypsum = () => layer("Placa de gesso", 12.5, 0.35, 800, 840);
const slab = () => layer("Laje de concreto", 100, 1.75, 2300, 900);
const steel = () => layer("Chapa de aço", 0.5, 50, 7850, 480);
const foam = () => layer("Núcleo de EPS", 40, 0.04, 20, 1400);
const wood = () => layer("Madeira", 15, 0.15, 600, 1600);
const concrete = () => layer("Concreto", 120, 1.75, 2300, 900);
const sandwich = () => [steel(), foam(), steel()];
const masonry = (core) => [
  layer("Reboco externo"),
  core,
  layer("Reboco interno"),
];
export const wallExamples = {
  "Bloco cerâmico": () =>
    masonry(layer("Cerâmica equivalente", 140, 0.7, 1200, 850)),
  "Bloco de concreto": () =>
    masonry(layer("Bloco equivalente", 140, 1.15, 1600, 900)),
  "Concreto maciço": () => [concrete()],
  Drywall: () => [gypsum(), air(), gypsum()],
  "Drywall com lã mineral": () => [
    gypsum(),
    layer("Lã mineral", 50, 0.04, 40, 840),
    gypsum(),
  ],
  "Painel sanduíche": sandwich,
  Madeira: () => [wood()],
};
export const tiles = {
  Fibrocimento: () => [layer("Fibrocimento", 6, 0.65, 1700, 840)],
  Cerâmica: () => [layer("Telha cerâmica", 12, 0.9, 1600, 920)],
  Metálica: () => [steel()],
  "Sanduíche com EPS": sandwich,
};
const linings = {
  "Forro PVC": () => [layer("Forro de PVC", 8, 0.2, 900, 1000)],
  "Forro de gesso": () => [gypsum()],
  "Forro de madeira": () => [wood()],
  Laje: () => [slab()],
  "Sem forro": () => [],
};
export const flatRoofs = {
  "Em aberto": null,
  "Laje exposta": () => [slab()],
  "Pavimento acima": () => [layer("Contrapiso", 30, 1.15, 2000, 1000), slab()],
  "Laje com isolamento": () => [foam(), slab()],
  "Laje com forro de gesso": () => [slab(), air(), gypsum()],
};
export const roofName = (tile, lining) =>
  lining +
  " + " +
  {
    Fibrocimento: "telha de fibrocimento",
    Cerâmica: "telha cerâmica",
    Metálica: "telha metálica",
    "Sanduíche com EPS": "telha sanduíche com EPS",
  }[tile];
export const pitched = Object.fromEntries(
  Object.keys(tiles).flatMap((tile) =>
    Object.keys(linings).map((lining) => [
      roofName(tile, lining),
      { tile, lining },
    ]),
  ),
);
export const roofs = [...Object.keys(flatRoofs), ...Object.keys(pitched)];
export const ceilings = Object.keys(linings);
function example(type, name, camadas) {
  return { ...start(type), camadas, modeloBase: name };
}
export const wallData = (name) => example("Parede", name, wallExamples[name]());
export function roofData(name) {
  const combo = pitched[name];
  if (!combo) {
    if (!flatRoofs[name]) return start("Cobertura");
    const data = example("Cobertura", name, flatRoofs[name]());
    if (name === "Pavimento acima") data.Rse = data.Rsi;
    return data;
  }
  const inside = linings[combo.lining]();
  return example("Cobertura", name, [
    ...tiles[combo.tile](),
    ...(inside.length ? [air(), ...inside] : []),
  ]);
}
