import { area, names } from "./footprint.js";
import { inspect } from "./review.js";
import { forCalculation } from "./defaults.js";
import { climate, validClimate } from "./energy.js";
import { result, start } from "./thermal.js";
import { roofData } from "./constructions.js";
import { metrics } from "./room.js";
import { thermalParts } from "./shared.js";
import { ventilated } from "./openings.js";

// Psychrometric approximation over liquid water (temperatures in °C, pressure in kPa).
export function outdoorGain(c, u) {
  if (!u.ar) return 0;
  const { dry: d, wet: w, alt } = c;
  if (w < 0) throw Error("Para bulbo úmido negativo, use o EnergyPlus.");
  const p = 101.325 * (1 - 2.25577e-5 * alt) ** 5.25588;
  const humidity = (t, f) => {
    const v = f * 0.61094 * Math.exp((17.625 * t) / (243.04 + t));
    return (0.621945 * v) / (p - v);
  };
  const out =
    ((2501 - 2.326 * w) * humidity(w, 1) - 1.006 * (d - w)) /
    (2501 + 1.86 * d - 4.186 * w);
  if (out < 0)
    throw Error("Os bulbos indicam umidade negativa. Confira o clima.");
  const enthalpy = (t, x) => 1.006 * t + (2501 + 1.86 * t) * x;
  const inside = humidity(u.temperatura, u.umidade / 100);
  const density = p / (0.287042 * (273.15 + d) * (1 + 1.607858 * out));
  return (
    (Math.max(0, enthalpy(d, out) - enthalpy(u.temperatura, inside)) *
      density *
      u.ar) /
    3.6
  );
}

// Steady, coincident gains of ONE room. No guessed opening area, air change
// through openings or transfer flow from neighbouring spaces.
export function estimate(
  { levels, floor: k, active: n, clima },
  sun = { wall: 400, roof: 800 },
) {
  const c = { ...climate, ...clima };
  if (!validClimate(c)) throw Error("Confira as temperaturas e a data.");
  if (
    ![sun.wall, sun.roof].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 1500,
    )
  )
    throw Error("Confira a radiação incidente.");
  const row = inspect(levels).find((a) => a.k === k && a.n === n);
  if (!row) throw Error("Escolha um ambiente.");
  const { up, down } = row;
  const prepared = forCalculation(levels, c),
    rs = prepared.levels[k],
    r = rs[n];
  const meta = prepared.report.find((a) => a.k === k && a.n === n),
    u = meta.u;
  const blockers = [],
    warnings = [],
    materials = new Set();
  if (row.items.some((a) => a.kind === "Geometria"))
    blockers.push("Resolva frestas e conflitos na Revisão.");
  if (up.total > up.linked || down.total > down.linked)
    blockers.push("Confirme as lajes na Ficha do ambiente inferior.");
  if (u.estado === "Sem climatização")
    blockers.push("Este ambiente está sem climatização.");
  if (meta.missing.length)
    blockers.push(
      "Informe " +
        meta.missing.join(", ") +
        " em Uso e zona. Use zero se não houver contribuição.",
    );
  if (blockers.length) return { meta, blockers };
  if (meta.walls.length)
    warnings.push(
      "Faces externas presumidas · " +
        meta.walls.map((f) => names(r)[f].toLowerCase()).join(", ") +
        ".",
    );
  if (meta.internal.length)
    warnings.push(
      "Faces sem troca presumidas · " +
        meta.internal.map((f) => names(r)[f].toLowerCase()).join(", ") +
        ".",
    );
  if (up.rest && meta.roof)
    warnings.push(
      "Teto sem definição. Considerado forro de PVC sob fibrocimento.",
    );
  if (down.rest && meta.floor)
    warnings.push(
      "Base sem definição. Considerado " + meta.floor.toLowerCase() + ".",
    );
  if (!r.paredes.some((p) => p.aberturas.length))
    warnings.push("Sem vãos cadastrados. Nenhuma janela foi presumida.");
  if (
    u.exaustao ||
    u.reposicao ||
    ["Laboratório", "Uso especial"].includes(meta.name)
  )
    warnings.push(
      "Parcial. Exaustão, reposição e processos exigem balanço específico.",
    );
  if (u.zona)
    warnings.push(
      "Só este ambiente. Para o conjunto da zona, use o EnergyPlus.",
    );
  const dt = Math.max(0, c.dry - u.temperatura),
    dg = Math.max(0, c.ground - u.temperatura);
  const parts = {
    Pessoas: u.atividade * u.pessoas,
    Iluminação: u.luz,
    Equipamentos: u.equip,
    "Ar externo": outdoorGain(c, u),
    "Paredes e vãos": 0,
    "Teto e piso": 0,
  };
  const faces = metrics(r).faces;
  const exposure = [0, 0, 0, 0];
  let internal = false;
  function conduct(data, size, label) {
    const { U, UA } = result(data, size);
    materials.add(
      label +
        " · U " +
        U.toFixed(2).replace(".", ",") +
        (data.origem === "Exemplo" ? " (exemplo)" : ""),
    );
    return UA;
  }
  const solar = (data, ua, intensity) =>
    data.modelo === "Vidro"
      ? 0
      : (ua *
          (data.modelo === "Camadas" ? data.camadas[0].solar : 0.6) *
          intensity) /
        20;
  r.paredes.forEach((p, f) => {
    const rem = thermalParts(rs, n, f).find((t) => t.vizinho == null);
    const exterior = ["Exterior", "Área externa coberta"].includes(p.contato);
    const direct = p.contato === "Exterior";
    const delta = exterior ? dt : p.contato === "Solo" ? dg : 0;
    if (p.trechos?.length || (!exterior && p.contato !== "Solo" && rem))
      internal = true;
    const orientation =
      Math.round(((faces[f].azimute - r.azimute + 360) % 360) / 90) % 4;
    const add = (data, size, label) => {
      const ua = conduct(data, size, label);
      parts["Paredes e vãos"] += ua * delta;
      if (direct)
        exposure[orientation] +=
          data.modelo === "Vidro"
            ? size * data.SHGC * sun.wall
            : solar(data, ua, sun.wall);
    };
    if (rem) add(rem.termica || start("Parede"), rem.area, "Parede");
    if (p.avanco)
      warnings.push(
        "A projeção da proteção solar só entra no modelo detalhado.",
      );
    for (const o of p.aberturas) {
      if (ventilated(o)) {
        warnings.push("Parcial. Vão permanente sem cálculo de troca de ar.");
        continue;
      }
      if (
        p.trechos?.some(
          (t) =>
            o.x >= t.from - 0.0001 &&
            o.x + o.largura <= t.until + 0.0001 &&
            o.peitoril + o.altura <= rs[t.vizinho].altura + 0.0001,
        )
      )
        continue;
      const data = o.termica || start(o.tipo);
      add(
        data,
        o.largura * o.altura,
        o.tipo +
          (data.modelo === "Vidro"
            ? " · SHGC " + String(data.SHGC).replace(".", ",")
            : ""),
      );
    }
  });
  let roof = 0;
  if (up.rest && r.topo !== "Pavimento acima") {
    const data = r.tetoTermico || roofData(r.topo),
      ua = conduct(data, up.rest, "Teto");
    parts["Teto e piso"] += ua * dt;
    roof = solar(data, ua, sun.roof);
  }
  if (down.rest && ["Solo", "Exterior"].includes(r.piso))
    parts["Teto e piso"] +=
      conduct(r.pisoTermico || start("Piso"), down.rest, "Piso") *
      (r.piso === "Solo" ? dg : dt);
  if (
    internal ||
    up.linked ||
    down.linked ||
    r.topo === "Pavimento acima" ||
    r.piso === "Pavimento inferior"
  )
    warnings.push(
      "Divisórias e lajes entre ambientes foram consideradas sem fluxo de calor.",
    );
  const base = Object.values(parts).reduce((s, x) => s + x, 0);
  const facade = Math.max(...exposure);
  parts["Sol na fachada"] = facade;
  parts["Sol no teto"] = roof;
  return {
    meta,
    blockers,
    parts,
    base,
    total: base + roof + facade,
    area: area(r),
    warnings: [...new Set(warnings)],
    materials: [...materials],
    azimuth: (r.azimute + 90 * exposure.indexOf(facade)) % 360,
  };
}
