import { forCalculation } from "./defaults.js";
import { validClimate, climate } from "./energy.js";
import { diagnosis, validMeta } from "./review.js";
import { sync } from "./shared.js";
import { valid } from "./room.js";
import { layout, describe, projection } from "./geometry.js";
import { validThermal } from "./thermal.js";

import { roofs } from "./constructions.js";
export { roofs };
export const bases = ["A confirmar", "Solo", "Pavimento inferior", "Exterior"];
export const contact = [
  "A confirmar",
  "Exterior",
  "Sala climatizada",
  "Sala sem climatização",
  "Corredor",
  "Garagem",
  "Poço de ventilação",
  "Solo",
  "Área externa coberta",
];
export const shade = (p) =>
  ["Brise", "Marquise"].includes(p.protecao) ? p.protecao : "Telhadinho";

export function readProject(raw) {
  const data = JSON.parse(raw);
  let levels;
  switch (data?.formato) {
    case "Vao/6":
    case "Vao/5":
    case "Vao/4":
      levels = data.levels;
      break;
    case "Vao/2":
      levels = [layout(data.rooms)];
      break;
    case "Sala/1":
      levels = [layout([data])];
      break;
    default:
      throw Error("Formato desconhecido");
  }
  if (!Array.isArray(levels) || !levels.length) throw Error("Sem pavimentos");
  for (const [k, rs] of levels.entries()) {
    if (!Array.isArray(rs)) throw Error("Pavimento inválido");
    for (const [index, r] of rs.entries()) {
      if (
        !valid(r) ||
        !validMeta(r) ||
        typeof r.nome !== "string" ||
        !Number.isFinite(r.x) ||
        !Number.isFinite(r.y) ||
        !roofs.includes(r.topo) ||
        !bases.includes(r.piso) ||
        !validThermal(r.pisoTermico, "Piso") ||
        !validThermal(r.tetoTermico, "Cobertura") ||
        !r.paredes.every(
          (p) =>
            contact.includes(p.contato) &&
            Number.isSafeInteger(p.revisao ?? 0) &&
            validThermal(p.termica, "Parede") &&
            p.aberturas.every((o) => validThermal(o.termica, o.tipo)),
        )
      )
        throw Error("Confira o ambiente " + (index + 1) + " em P" + k);
      if (rs.slice(0, index).some((a) => projection(a, r) > 0))
        throw Error("Ambientes sobrepostos em P" + k);
    }
  }
  levels.forEach(sync);
  const floor =
    Number.isInteger(data.floor) && levels[data.floor] ? data.floor : 0;
  const active =
    Number.isInteger(data.active) && levels[floor][data.active]
      ? data.active
      : 0;
  if (data.clima !== undefined && !validClimate(data.clima))
    throw Error("Clima inválido");
  return {
    levels,
    floor,
    active,
    ...(data.clima ? { clima: data.clima } : {}),
  };
}

export function exportProject(state) {
  return {
    formato: "Vao/6",
    ...state,
    resumo: describe(state.levels),
    hipoteses: {
      versao: "6.1",
      clima: state.clima || climate,
      ambientes: forCalculation(
        state.levels,
        state.clima || climate,
      ).report.map(
        ({
          room,
          name,
          k,
          n,
          fallback,
          u,
          missing,
          walls,
          internal,
          floor,
          roof,
        }) => ({
          ambiente: room,
          pavimento: k,
          indice: n,
          perfil: name,
          camposComPadrao: fallback,
          faltantes: missing,
          usoEfetivo: Object.fromEntries(
            [
              "estado",
              "pessoas",
              "luz",
              "equip",
              "ar",
              "exaustao",
              "reposicao",
              "temperatura",
              "umidade",
              "inicio",
              "fim",
              "atividade",
            ].map((key) => [key, u[key] ?? null]),
          ),
          facesExternasPresumidas: walls,
          facesInternasPresumidas: internal,
          pisoPresumido: floor,
          coberturaPresumida: roof,
        }),
      ),
    },
    ...diagnosis(state.levels, state.clima?.target),
  };
}
export function historyStack(limit = 40) {
  const past = [],
    future = [];
  function save(list, state) {
    list.push(structuredClone(state));
    if (list.length > limit) list.shift();
  }
  return {
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    record(state) {
      save(past, state);
      future.length = 0;
    },
    undo(state) {
      if (!past.length) return;
      save(future, state);
      return past.pop();
    },
    redo(state) {
      if (!future.length) return;
      save(past, state);
      return future.pop();
    },
  };
}
