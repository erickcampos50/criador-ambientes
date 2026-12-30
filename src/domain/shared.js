import { contacts, interval } from "./geometry.js";
import { edges } from "./footprint.js";
import { rnd } from "./room.js";

// Original openings are the source of truth. Derived copies never create
// more copies, even when a floor is duplicated or its room indices change.
export function stripDerived(r) {
  for (const p of r.paredes) {
    delete p.trechos;
    p.aberturas = p.aberturas.filter((o) => !o.espelho);
  }
  return r;
}
export function reversed(d) {
  if (!d) return;
  const copy = structuredClone(d);
  if (copy.modelo === "Camadas") {
    copy.camadas.reverse();
    [copy.Rsi, copy.Rse] = [copy.Rse, copy.Rsi];
  }
  return copy;
}
export function surfaces(rs) {
  return rs.flatMap((r) => r.paredes);
}
export function effective(r, i) {
  const p = r.paredes[i],
    all = p.trechos || [];
  return all.length === 1 &&
    Math.abs(all[0].area - edges(r)[i].length * r.altura) < 0.0001
    ? all[0].termica
    : p.termica;
}
export function sync(rs) {
  rs.forEach(stripDerived);
  const warnings = new Set();
  const walls = rs.map(edges);
  for (const e of contacts(rs)) {
    const { a, b, face, oposta } = e,
      pa = rs[a].paredes[face],
      pb = rs[b].paredes[oposta];
    const useA =
      pa.termica && (!pb.termica || (pa.revisao || 0) >= (pb.revisao || 0));
    let conflictFound = false;
    const da = useA ? pa.termica : reversed(pb.termica);
    const db = useA ? reversed(pa.termica) : pb.termica;
    for (const [i, f, j, g, d] of [
      [a, face, b, oposta, da],
      [b, oposta, a, face, db],
    ]) {
      const p = rs[i].paredes[f],
        q = rs[j].paredes[g],
        w = walls[i][f],
        v = walls[j][g];
      const { from, until } = interval(e, w);
      (p.trechos ??= []).push({
        vizinho: j,
        face: g,
        from,
        until,
        area: e.area,
        termica: structuredClone(d),
      });
      const issue = () => {
        conflictFound = true;
      };
      for (const [n, o] of p.aberturas.entries()) {
        if (
          o.espelho ||
          o.x >= until ||
          o.x + o.largura <= from ||
          o.peitoril >= rs[j].altura
        )
          continue;
        const x = rnd((w.start + w.sign * o.x - v.start) * v.sign - o.largura);
        if (
          o.x < from - 0.0001 ||
          o.x + o.largura > until + 0.0001 ||
          o.peitoril + o.altura > rs[j].altura - 0.09999 ||
          x < 0.05 ||
          x + o.largura > v.length - 0.04999
        ) {
          issue();
          continue;
        }
        const conflict = q.aberturas.find(
          (z) => z.x < x + o.largura + 0.04999 && x < z.x + z.largura + 0.04999,
        );
        if (conflict) {
          issue();
          continue;
        }
        q.aberturas.push({
          ...structuredClone(o),
          x,
          termica: reversed(o.termica),
          espelho: { sala: i, face: f, indice: n },
        });
      }
    }
    if (conflictFound) {
      pa.trechos.at(-1).conflito = pb.trechos.at(-1).conflito = true;
      warnings.add(
        "Revise os vãos entre nº " + (a + 1) + " e nº " + (b + 1) + ".",
      );
    }
  }
  return [...warnings];
}

// Editing from the opposite room transfers ownership to the edited side.
// Remove the former origin before deriving its new reflection.
export function prepareEdit(rs, n, f, copy, thermalEdit = false) {
  const old = rs[n].paredes[f],
    next = copy.paredes[f];
  if (
    thermalEdit ||
    JSON.stringify(next.termica) !== JSON.stringify(old.termica)
  ) {
    next.revisao = 1 + Math.max(0, ...surfaces(rs).map((p) => p.revisao || 0));
  }
  if (JSON.stringify(next.aberturas) === JSON.stringify(old.aberturas)) return;
  for (const a of [...old.aberturas].reverse()) {
    if (!a.espelho) continue;
    const { sala, face, indice } = a.espelho;
    const edited = next.aberturas.find(
      (b) =>
        b.espelho?.sala === sala &&
        b.espelho.face === face &&
        b.espelho.indice === indice,
    );
    if (edited && JSON.stringify(a) === JSON.stringify(edited)) continue;
    const source = rs[sala].paredes[face];
    if (edited) {
      const w = edges(copy)[f],
        v = edges(rs[sala])[face];
      const x = rnd(
        (w.start + w.sign * edited.x - v.start) * v.sign - edited.largura,
      );
      if (
        x < 0.05 ||
        x + edited.largura > v.length - 0.04999 ||
        edited.peitoril + edited.altura > rs[sala].altura - 0.09999
      )
        throw Error("O vão ultrapassa a divisória.");
    }
    source.aberturas.splice(indice, 1);
    if (edited) delete edited.espelho;
  }
}

// An isolated copy keeps visible openings. With both rooms present, derive
// the mirror afresh so its index points to the new room on the new floor.
export function copySelection(rooms, indices) {
  return indices.map((n) => {
    const original = rooms[n],
      copy = structuredClone(original);
    copy.paredes.forEach((p, f) => {
      if (p.trechos?.length === 1 && !indices.includes(p.trechos[0].vizinho)) {
        const data = effective(original, f);
        if (data) p.termica = structuredClone(data);
      }
      delete p.trechos;
      p.aberturas = p.aberturas.filter(
        (o) => !o.espelho || !indices.includes(o.espelho.sala),
      );
      for (const o of p.aberturas) delete o.espelho;
    });
    return copy;
  });
}

// Subtract only the part of each opening inside each contact's rectangle.
export function thermalParts(rooms, n, f) {
  const r = rooms[n],
    p = r.paredes[f];
  let remainder =
    edges(r)[f].length * r.altura -
    p.aberturas.reduce((s, o) => s + o.altura * o.largura, 0);
  const parts = (p.trechos || []).map((t) => {
    const h = rooms[t.vizinho].altura;
    let net = t.area;
    for (const o of p.aberturas) {
      const width = Math.max(
        0,
        Math.min(o.x + o.largura, t.until) - Math.max(o.x, t.from),
      );
      const height = Math.max(0, Math.min(o.altura, h - o.peitoril));
      net -= width * height;
    }
    remainder -= net;
    return { area: net, termica: t.termica, vizinho: t.vizinho };
  });
  if (remainder > 0.000001) parts.push({ area: remainder, termica: p.termica });
  return parts;
}
