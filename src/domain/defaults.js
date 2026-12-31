import { area, edges } from "./footprint.js";
import { rnd } from "./room.js";
import { roofName } from "./constructions.js";

// Only the choice of profile is persisted. Derived values live on a calculation copy.
export const profiles = {
  "Sala de estar": {
    people: 3,
    light: 5,
    watts: 120,
    hours: [14, 22],
    activity: 108,
  },
  Quarto: { people: 2, light: 5, watts: 0, hours: [22, 8], activity: 81 },
  "Sala de aula": {
    density: 1.5,
    light: 9,
    equipment: 15,
    air: [3.8, 0.3],
    hours: [8, 16],
  },
  Escritório: {
    density: 10,
    light: 9,
    equipment: 15,
    air: [2.5, 0.3],
    hours: [8, 18],
  },
  Biblioteca: {
    density: 10,
    light: 9,
    equipment: 5,
    air: [2.5, 0.6],
    hours: [8, 18],
  },
  Corredor: { people: 0, light: 4, watts: 0, hours: [7, 22], passive: true },
  Laboratório: { special: true, hours: [8, 18] },
  "Uso especial": { special: true, hours: [0, 24] },
};
export const profileNames = Object.keys(profiles);
export function suggest(name) {
  const s = (name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (/laborat|\blab\b/.test(s)) return "Laboratório";
  if (
    /cirurg|hospital|uti\b|clinica|cozinha|servidor|data center|processo|esterili|farmac|auditor|oficina|academia|restaurante|odont|limpa\b/.test(
      s,
    )
  )
    return "Uso especial";
  if (/quarto|dormit|suite/.test(s)) return "Quarto";
  if (/bibliot|acervo|leitura/.test(s)) return "Biblioteca";
  if (/corredor|circulacao/.test(s)) return "Corredor";
  if (/aula|didatic|ensino/.test(s)) return "Sala de aula";
  if (/escritor|gabinete|administr|secretaria/.test(s)) return "Escritório";
  if (/^sala$|estar|living|sala em [lu]$/.test(s)) return "Sala de estar";
  return "Uso especial";
}
export const kindOf = (r) => r.perfil || suggest(r.nome);
export const essentials = {
  pessoas: "pessoas",
  luz: "luz",
  equip: "equipamentos",
  ar: "ar externo",
  exaustao: "exaustão",
  reposicao: "reposição",
};
export function resolveUse(r, c) {
  const name = kindOf(r),
    p = profiles[name],
    raw = r.uso || {},
    size = area(r);
  const fallback = [],
    missing = [],
    u = { ...raw };
  const set = (key, val) => {
    if (u[key] == null || u[key] === "A confirmar") {
      if (val == null) {
        missing.push(essentials[key] || key);
        return;
      }
      u[key] = val;
      fallback.push(key);
    }
  };
  set("estado", p.passive ? "Sem climatização" : "Climatizado");
  set("temperatura", c.target);
  set("umidade", 55);
  set("inicio", p.hours[0]);
  set("fim", p.hours[1]);
  if (u.inicio === u.fim) {
    if (raw.inicio == null) u.inicio = 0;
    else if (raw.fim == null) u.fim = 24;
  }
  set("pessoas", p.special ? null : (p.people ?? Math.ceil(size / p.density)));
  set("luz", p.special ? null : rnd(p.light * size));
  set("equip", p.special ? null : (p.watts ?? rnd(p.equipment * size)));
  set(
    "ar",
    p.special
      ? null
      : p.air && u.estado === "Climatizado"
        ? rnd(3.6 * (p.air[0] * u.pessoas + p.air[1] * size))
        : 0,
  );
  set("exaustao", p.special ? null : 0);
  set("reposicao", p.special ? null : 0);
  // A project override applies to all spaces. Otherwise distinguish sleeping from seated use.
  u.atividade =
    c.customActivity || c.activity !== 120
      ? c.activity
      : (p.activity ?? c.activity);
  return { name, u, fallback, missing, activity: u.atividade };
}
export const exposures = [
  "Todas externas",
  "Frente e faces com janela",
  "Só faces com janela",
  "Todas internas",
];
export const defaultRoof = roofName("Fibrocimento", "Forro PVC");
export function forCalculation(levels, c) {
  const next = structuredClone(levels),
    report = [];
  for (const [k, rs] of next.entries())
    for (const [n, r] of rs.entries()) {
      const row = resolveUse(r, c);
      r.uso = row.u;
      row.walls = [];
      row.internal = [];
      r.paredes.forEach((p, f) => {
        if (p.contato !== "A confirmar") return;
        const window = p.aberturas.some(
          (o) =>
            o.tipo === "Janela" &&
            !p.trechos?.some(
              (t) =>
                o.x >= t.from - 0.0001 &&
                o.x + o.largura <= t.until + 0.0001 &&
                o.peitoril + o.altura <= rs[t.vizinho].altura + 0.0001,
            ),
        );
        const mode = exposures.indexOf(r.exposicao);
        const outside =
          mode <= 0 || (mode === 1 && f === 0) || (mode < 3 && window);
        p.contato = outside ? "Exterior" : "Sala climatizada";
        if (
          !p.trechos?.length ||
          p.trechos.reduce((s, t) => s + t.area, 0) < wallSize(r, f) - 0.0001
        )
          (outside ? row.walls : row.internal).push(f);
      });
      if (r.piso === "A confirmar")
        row.floor = r.piso = k === 0 ? "Solo" : "Exterior";
      if (r.topo === "Em aberto") row.roof = r.topo = defaultRoof;
      report.push({ ...row, k, n, room: r.nome });
    }
  return { levels: next, report };
}
function wallSize(r, f) {
  return edges(r)[f].length * r.altura;
}
