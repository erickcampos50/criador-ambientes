import { exposures, profileNames, kindOf, resolveUse } from "./defaults.js";
import { area, edges, names } from "./footprint.js";
import { contacts, projection, totals } from "./geometry.js";
import { rnd, valid, metrics } from "./room.js";
import { sync, thermalParts } from "./shared.js";
import { ventilated, openArea } from "./openings.js";
import { wallData } from "./constructions.js";
import { start, validThermal } from "./thermal.js";
export const sources = [
  "A confirmar",
  "Medido",
  "Projeto",
  "Estimado",
  "Informado",
  "Catálogo",
  "Sugestão",
];
export const trust = ["Pendente", "Baixa", "Média", "Alta"];
export const uses = ["A confirmar", "Climatizado", "Sem climatização"];
export const fields = {
  pessoas: ["Pessoas", 0, 100000],
  luz: ["Iluminação (W)", 0, 1e8],
  equip: ["Equipamentos (W)", 0, 1e8],
  ar: ["Ar externo (m³/h)", 0, 1e7],
  exaustao: ["Exaustão (m³/h)", 0, 1e7],
  reposicao: ["Reposição (m³/h)", 0, 1e7],
  temperatura: ["Meta (°C)", 5, 45],
  umidade: ["Umidade alvo (%)", 1, 100],
  inicio: ["Início (h)", 0, 23],
  fim: ["Fim (h)", 1, 24],
};
const str = (x) => typeof x === "string" && x.length <= 500;
const record = (x) => x && typeof x === "object" && !Array.isArray(x);
export function validMeta(r) {
  if (r.exposicao !== undefined && !exposures.includes(r.exposicao))
    return false;
  if (r.perfil !== undefined && !profileNames.includes(r.perfil)) return false;
  const u = r.uso;
  if (
    r.folgas !== undefined &&
    (!Array.isArray(r.folgas) || !r.folgas.every(str))
  )
    return false;
  if (
    r.fontes !== undefined &&
    (!record(r.fontes) ||
      !Object.values(r.fontes).every((x) => sources.includes(x)))
  )
    return false;
  if (
    (r.confianca !== undefined && !trust.includes(r.confianca)) ||
    (r.observacao !== undefined && !str(r.observacao))
  )
    return false;
  if (
    (r.protegido !== undefined && typeof r.protegido !== "boolean") ||
    (r.ligarAcima !== undefined && typeof r.ligarAcima !== "boolean")
  )
    return false;
  if (
    !validThermal(r.lajeTermica, "Cobertura") ||
    !r.paredes.every(
      (p) =>
        validThermal(p.externa, "Parede") &&
        p.aberturas.every(
          (o) => o.fonteMedida === undefined || sources.includes(o.fonteMedida),
        ),
    )
  )
    return false;
  if (u === undefined) return true;
  return (
    record(u) &&
    uses.includes(u.estado) &&
    sources.includes(u.origem) &&
    trust.includes(u.confianca) &&
    str(u.zona) &&
    str(u.notas) &&
    Object.entries(fields).every(
      ([key, [, a, b]]) =>
        u[key] == null ||
        (Number.isFinite(u[key]) &&
          u[key] >= a &&
          u[key] <= b &&
          (!["pessoas", "inicio", "fim"].includes(key) ||
            Number.isInteger(u[key]))),
    ) &&
    !(u.inicio != null && u.fim != null && u.inicio === u.fim)
  );
}
export const blankUse = () => ({
  estado: uses[0],
  origem: sources[0],
  confianca: trust[0],
  zona: "",
  notas: "",
});
export const id = (k, n) => "P" + k + " · nº " + (n + 1);
export const zone = (r, k, n) => r.uso?.zona?.trim() || id(k, n);
export function surface(levels, k, n, up) {
  const r = levels[k][n],
    other = levels[k + (up ? 1 : -1)] || [],
    size = area(r),
    links = [];
  const bottom = up ? levels[k] : other;
  const h = Math.max(2.4, ...bottom.map((b) => b.altura));
  other.forEach((b, index) => {
    const a = projection(r, b);
    if (a < 1e-7) return;
    const lower = up ? r : b,
      upper = up ? b : r;
    const aligned = Math.abs(lower.altura - h) < 1e-5;
    const confirmed =
      aligned &&
      (lower.ligarAcima ??
        (lower.topo === "Pavimento acima" &&
          upper.piso === "Pavimento inferior"));
    links.push({ index, area: rnd(a), aligned, confirmed });
  });
  const total = rnd(links.reduce((sum, t) => sum + t.area, 0)),
    linked = rnd(
      links.filter((t) => t.confirmed).reduce((s, t) => s + t.area, 0),
    );
  return { links, total, linked, rest: rnd(size - linked), size: rnd(size) };
}
export function exposed(r, f) {
  return Math.max(
    0,
    rnd(
      edges(r)[f].length * r.altura -
        (r.paredes[f].trechos || []).reduce((s, t) => s + t.area, 0),
    ),
  );
}
export function gaps(rs) {
  const list = [],
    walls = rs.map(edges);
  for (let a = 0; a < rs.length; a++)
    for (let b = a + 1; b < rs.length; b++) {
      for (const u of walls[a])
        for (const v of walls[b]) {
          if ((u.dir + 2) % 4 !== v.dir) continue;
          const delta = rnd(v.fixed - u.fixed),
            distance = delta * [-1, 1, 1, -1][u.dir];
          if (distance <= 0 || distance > 0.05) continue;
          const length = rnd(
            Math.min(u.low + u.length, v.low + v.length) -
              Math.max(u.low, v.low),
          );
          if (length >= 0.2) {
            const key = JSON.stringify([
              a,
              b,
              u.axis,
              u.fixed,
              v.fixed,
              u.low,
              v.low,
              u.length,
              v.length,
            ]);
            list.push({
              a,
              b,
              axis: u.axis === "x" ? "y" : "x",
              delta,
              length,
              key,
              intentional: !!rs[a].folgas?.includes(key),
            });
          }
        }
    }
  return list;
}
export function changeReport(levels, k, next, active) {
  const rs = levels[k],
    messages = [],
    newLevels = levels.slice();
  newLevels[k] = next;
  const moved = rs.flatMap((r, n) =>
    n !== active && (r.x !== next[n].x || r.y !== next[n].y)
      ? [r.nome + " (nº " + (n + 1) + ")"]
      : [],
  );
  if (moved.length)
    messages.push(
      "Vizinhos deslocados (" + moved.length + ") · " + moved.join(", "),
    );
  const key = (t) => [t.a, t.b, t.face, t.oposta].join("/");
  const after = new Set(contacts(next).map(key)),
    lost = contacts(rs).filter((t) => !after.has(key(t)));
  if (lost.length)
    messages.push(
      "Contatos perdidos · " +
        lost.map((t) => t.a + 1 + " ↔ " + (t.b + 1)).join(", "),
    );
  const mirrors = (rooms) =>
    new Map(
      rooms.flatMap((r, n) =>
        r.paredes.flatMap((p, i) =>
          p.aberturas
            .filter((o) => o.espelho)
            .map((o) => [
              [n, i, o.espelho.sala, o.espelho.face, o.espelho.indice].join(
                "/",
              ),
              o.tipo,
            ]),
        ),
      ),
    );
  const links = mirrors(next),
    disconnected = [...mirrors(rs)]
      .filter(([key]) => !links.has(key))
      .map(([, type]) => type);
  if (disconnected.length)
    messages.push(
      "Vãos desvinculados · " +
        disconnected.length +
        " (" +
        [...new Set(disconnected)]
          .map(
            (type) =>
              type + " × " + disconnected.filter((t) => t === type).length,
          )
          .join(", ") +
        ")",
    );
  const before = gaps(rs).map((g) => JSON.stringify(g));
  const fresh = gaps(next).filter((g) => !before.includes(JSON.stringify(g)));
  if (fresh.length)
    messages.push(
      "Frestas de até 5 cm · " +
        fresh.length +
        ". Cancele para manter a posição anterior ou use Revisão para encaixar.",
    );
  for (let n = 0; n < rs.length; n++)
    for (const up of [true, false]) {
      if (!levels[k + (up ? 1 : -1)]?.length) continue;
      const a = surface(levels, k, n, up),
        b = surface(newLevels, k, n, up);
      const diff = rnd(b.size - b.total - a.size + a.total);
      if (diff > 0.0001)
        messages.push(
          rs[n].nome +
            " · mais " +
            diff +
            " m² sem projeção " +
            (up ? "acima" : "abaixo"),
        );
    }
  if (messages.length)
    messages.push(
      "Paredes sem vizinho · " +
        rnd(totals(rs).perimetroBruto_m2) +
        " → " +
        rnd(totals(next).perimetroBruto_m2) +
        " m²",
    );
  return messages;
}
export function inspect(levels, target = 24) {
  const rows = [],
    all = levels.flat(),
    counts = new Map(),
    zones = new Map();
  for (const r of all) {
    counts.set(r.nome, (counts.get(r.nome) || 0) + 1);
    if (r.uso?.zona) {
      const key = r.uso.zona;
      if (!zones.has(key)) zones.set(key, new Set());
      const u = resolveUse(r, { target, activity: 120 }).u;
      zones
        .get(key)
        .add([u.estado, u.temperatura, u.umidade, u.inicio, u.fim].join("/"));
    }
  }
  levels.forEach((rs, k) => {
    const holes = gaps(rs);
    rs.forEach((r, n) => {
      const items = [],
        up = surface(levels, k, n, true),
        down = surface(levels, k, n, false);
      const warn = (kind, text) => items.push({ kind, text });
      const near = holes.filter((g) => g.a === n || g.b === n);
      for (const g of near)
        if (!g.intentional)
          warn(
            "Geometria",
            "Fresta de " +
              rnd(Math.abs(g.delta) * 100) +
              " cm com nº " +
              ((n === g.a ? g.b : g.a) + 1),
          );
      if (counts.get(r.nome) > 1) warn("Identificação", "Nome repetido");
      if (up.total > up.linked)
        warn(
          "Teto",
          up.links.some((t) => !t.aligned)
            ? "Pés-direitos diferentes. Confira a cota da laje."
            : "Confirmar " + up.total + " m² sob pavimento",
        );
      if (down.total > down.linked)
        warn("Piso", "Confirmar " + down.total + " m² sobre pavimento");
      if (
        up.rest &&
        (r.topo === "Em aberto" ||
          (r.topo === "Pavimento acima" && up.size > up.total))
      )
        warn("Teto", "Revisar cobertura sem vizinho acima");
      if (
        down.rest &&
        (r.piso === "A confirmar" ||
          (r.piso === "Pavimento inferior" && down.size > down.total) ||
          (r.piso === "Solo" && k > 0))
      )
        warn("Piso", "Revisar base do piso");
      let missing = 0,
        examples = 0;
      const data = (t) => {
        if (!t) missing++;
        else if (t.origem === "Exemplo") examples++;
      };
      if (up.rest) data(r.tetoTermico);
      if (up.linked) data(r.lajeTermica);
      if (down.rest) data(r.pisoTermico);
      const faces = names(r);
      r.paredes.forEach((p, f) => {
        if (exposed(r, f) > 0 && p.contato === "A confirmar")
          warn(
            "Paredes",
            faces[f] + " · " + exposed(r, f) + " m² sem condição definida",
          );
        if (p.trechos?.some((t) => t.conflito))
          warn("Geometria", "Vão incompatível em " + faces[f]);
        for (const part of thermalParts(rs, n, f))
          if (part.area > 0.00001) data(part.termica);
        for (const o of p.aberturas) if (!ventilated(o)) data(o.termica);
      });
      if (missing || examples)
        warn(
          "Materiais",
          missing + " sem composição · " + examples + " de exemplo",
        );
      const u = r.uso;
      if (
        u &&
        (!u.origem || u.origem === sources[0] || u.confianca === trust[0])
      )
        warn("Origem", "Verifique a fonte e a confiança do perfil de uso");
      if (
        !u ||
        u.estado === uses[0] ||
        Object.keys(fields).some(
          (key) =>
            u[key] == null &&
            !(u.estado === uses[2] && ["temperatura", "umidade"].includes(key)),
        )
      ) {
        const { missing } = resolveUse(r, { target, activity: 120 });
        if (missing.length) warn("Uso", "Informar " + missing.join(", "));
        else warn("Hipóteses", kindOf(r) + " · campos em branco usam padrões");
      }
      if (u?.zona && zones.get(u.zona).size > 1)
        warn("Uso", "Metas ou horários diferentes na mesma zona");
      if ((u?.exaustao || 0) > (u?.reposicao || 0) + (u?.ar || 0))
        warn("Uso", "Revisar reposição do ar extraído");
      const sourceKeys = [
        "largura",
        "profundidade",
        "altura",
        "azimute",
        ...(up.rest ? ["topo"] : []),
        ...(down.rest ? ["piso"] : []),
        ...(r.forma ? ["base", "alaE"] : []),
        ...(r.forma === "U" ? ["alaD"] : []),
      ];
      if (
        !r.confianca ||
        r.confianca === trust[0] ||
        sourceKeys.some(
          (key) =>
            !r.fontes?.[key] ||
            [sources[0], sources[6]].includes(r.fontes[key]),
        ) ||
        r.paredes.some((p) =>
          p.aberturas.some(
            (o) =>
              !o.fonteMedida ||
              o.fonteMedida === sources[0] ||
              o.fonteMedida === "Sugestão",
          ),
        )
      )
        warn("Origem", "Confira as fontes das medidas e aberturas");
      rows.push({ r, k, n, up, down, near, items });
    });
  });
  return rows;
}
export function zonesReport(levels) {
  const zones = new Map();
  levels.forEach((rs, k) =>
    rs.forEach((r, n) => {
      const u = r.uso,
        tag = zone(r, k, n),
        z = zones.get(tag) || {
          zona: tag,
          ambientes: [],
          area: 0,
          volume: 0,
          pessoas: 0,
          luz: 0,
          equip: 0,
          ar: 0,
          exaustao: 0,
          reposicao: 0,
          pendentes: [],
          aberturas: [],
        };
      z.ambientes.push(id(k, n));
      z.area = rnd(z.area + area(r));
      z.volume = rnd(z.volume + area(r) * r.altura);
      for (const field of [
        "pessoas",
        "luz",
        "equip",
        "ar",
        "exaustao",
        "reposicao",
      ]) {
        if (u?.[field] == null) {
          if (!z.pendentes.includes(field)) z.pendentes.push(field);
        } else z[field] = rnd(z[field] + u[field]);
      }
      r.paredes.forEach((p, f) =>
        p.aberturas.forEach((o) => {
          if (!ventilated(o)) return;
          const t = p.trechos?.find(
            (t) =>
              o.x >= t.from - 0.0001 &&
              o.x + o.largura <= t.until + 0.0001 &&
              o.peitoril + o.altura <= rs[t.vizinho].altura + 0.0001,
          );
          const dest = t ? zone(rs[t.vizinho], k, t.vizinho) : p.contato;
          if (o.espelho && t && dest === tag) return;
          z.aberturas.push({
            origem: id(k, n),
            face: f,
            tipo: o.tipo,
            destino: t?.conflito ? "Revisar" : dest,
            areaLivre: rnd(openArea(o)),
            interna: !!t && dest === tag,
          });
        }),
      );
      zones.set(tag, z);
    }),
  );
  return [...zones.values()];
}
export function reconcile(levels, selected, enabled = true) {
  const changes = [];
  for (let k = 0; k < levels.length - 1; k++)
    levels[k].forEach((r, n) => {
      if (!selected.has(id(k, n)) || r.protegido) return;
      const s = surface(levels, k, n, true);
      if (
        !s.total ||
        s.links.some((t) => !t.aligned || levels[k + 1][t.index].protegido)
      )
        return;
      if (r.ligarAcima !== enabled) {
        r.ligarAcima = enabled;
        changes.push(r.nome + " · " + s.total + " m²");
      }
    });
  return changes;
}
export function batch(levels, keys, config) {
  const selected = new Set(keys);
  const changes = [];
  const next = structuredClone(levels);

  const counters = new Map(),
    used = new Set(
      next.flatMap((rs, k) =>
        rs
          .filter((r, n) => !selected.has(id(k, n)) || r.protegido)
          .map((r) => r.nome),
      ),
    );
  for (const [k, rs] of next.entries())
    rs.forEach((r, n) => {
      if (!selected.has(id(k, n)) || r.protegido) return;
      const prev = JSON.stringify(r);
      if (config.perfil) r.perfil = config.perfil;
      if (config.number) {
        r.perfil ??= kindOf(r);
        const prefix =
          config.prefix || r.nome.replace(/\s*\d+$/, "").trim() || "Sala";
        const key = k + "-" + prefix;
        let i = counters.get(key) || 0;
        do {
          i++;
          r.nome = prefix + " " + (k + 1) + String(i).padStart(2, "0");
        } while (used.has(r.nome));
        counters.set(key, i);
        used.add(r.nome);
      }
      if (config.height != null && config.height !== r.altura) {
        r.altura = config.height;
        r.fontes = { ...r.fontes, altura: "A confirmar" };
      }
      if (config.zona !== undefined || config.use) {
        const old = r.uso || blankUse();
        r.uso = {
          ...(config.use ? structuredClone(config.use) : old),
          zona: config.zona ?? old.zona,
        };
      }
      const faces = metrics(r).faces;
      r.paredes.forEach((p, f) => {
        if (!exposed(r, f)) return;
        if (
          config.orientation &&
          ["N", "L", "S", "O"][Math.floor((faces[f].azimute + 45) / 90) % 4] !==
            config.orientation
        )
          return;
        if (config.contact && (!config.keep || p.contato === "A confirmar"))
          p.contato = config.contact;
        if (!["Exterior", "Área externa coberta"].includes(p.contato)) return;
        if (config.wall && (!config.keep || (!p.externa && !p.termica))) {
          const d = wallData(config.wall);
          p.externa = d;
        }
        if (config.glass)
          for (const o of p.aberturas) {
            if (
              o.tipo !== "Janela" ||
              o.espelho ||
              (config.keep && o.termica) ||
              p.trechos?.some(
                (t) =>
                  o.x < t.until &&
                  o.x + o.largura > t.from &&
                  o.peitoril < rs[t.vizinho].altura,
              )
            )
              continue;
            o.termica = { ...start("Janela"), ...config.glass };
          }
      });
      if (
        !valid(r) ||
        !validMeta(r) ||
        r.paredes.some((p) =>
          p.aberturas.some((o) => !validThermal(o.termica, o.tipo)),
        )
      )
        throw Error(
          "Confira os parâmetros de " +
            r.nome +
            ". Nenhuma alteração foi aplicada.",
        );
      if (JSON.stringify(r) !== prev) changes.push(id(k, n) + " · " + r.nome);
    });
  if (config.link)
    changes.push(...reconcile(next, selected, config.link === "sim"));
  for (const [k, rs] of next.entries())
    rs.forEach((r, n) => {
      if (!selected.has(id(k, n)) || r.protegido) return;
      for (const [key, property, empty] of [
        ["topo", "tetoTermico", "Em aberto"],
        ["piso", "pisoTermico", "A confirmar"],
      ]) {
        if (
          !config[key] ||
          r[key] === config[key] ||
          (config.keep && (r[key] !== empty || r[property]))
        )
          continue;
        if (!surface(next, k, n, key === "topo").rest) continue;
        const removed = !!r[property];
        delete r[property];
        r[key] = config[key];
        r.fontes = { ...r.fontes, [key]: "A confirmar" };
        changes.push(
          id(k, n) +
            " · " +
            key +
            " · " +
            r[key] +
            (removed ? " (retirar composição anterior)" : ""),
        );
      }
    });
  next.forEach(sync);
  return { next, changes };
}
export function diagnosis(levels, target = 24) {
  const rows = inspect(levels, target);
  return {
    zonas: zonesReport(levels),
    revisao: rows.map(({ r, k, n, up, down, items }) => ({
      id: id(k, n),
      nome: r.nome,
      pendencias: items,
      teto: up,
      piso: down,
      faces: metrics(r).faces,
    })),
  };
}
