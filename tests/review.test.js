import test from "node:test";
import assert from "node:assert/strict";
import { room, space, valid, metrics } from "../src/domain/room.js";
import { opaque } from "../src/domain/openings.js";
import { readProject, exportProject } from "../src/domain/project.js";
import { sync } from "../src/domain/shared.js";
import { push } from "../src/domain/geometry.js";
import {
  inspect,
  changeReport,
  gaps,
  id,
  batch,
  surface,
  blankUse,
  zonesReport,
} from "../src/domain/review.js";
import { energyModel, readCooling, climate } from "../src/domain/energy.js";

const create = (nome, x = 0, y = 0, w = 8, d = 7) => ({
  ...room(w, d, 3.2),
  nome,
  perfil: nome.startsWith("Corredor") ? "Corredor" : "Sala de aula",
  x,
  y,
  piso: "Solo",
  topo: "Laje exposta",
});
const selectAll = (levels) => inspect(levels).map(({ k, n }) => id(k, n));
function school() {
  const levels = Array.from({ length: 3 }, () => {
    const rs = Array.from({ length: 6 }, (_, i) => {
      const r = create("Sala 101", i * 8);
      r.paredes[2].aberturas.push(space(r, 2, "Porta"));
      for (let j = 0; j < 3; j++)
        r.paredes[0].aberturas.push(space(r, 0, "Janela"));
      return r;
    });
    rs.push(create("Corredor 1", 0, 7, 48, 2.4));
    sync(rs);
    return rs;
  });
  return levels;
}
test("Bloco didático · a perda de seis portas é visível antes de aplicar a folga", () => {
  const levels = school(),
    rs = structuredClone(levels[0]);
  rs[6].y = 7.01;
  sync(rs);
  assert.equal(gaps(rs).length, 6);
  const msg = changeReport(levels, 0, rs, 6).join(" ");
  assert.match(msg, /Vãos desvinculados · 6/);
  assert.match(msg, /367.36 → 674.56/);
  assert.throws(() => energyModel([rs]), /frestas/);
  for (const g of gaps(rs)) rs[g.a].folgas = [g.key];
  assert.ok(
    !inspect([rs]).some((a) => a.items.some((t) => t.kind === "Geometria")),
  );
  rs[6].y = 7.02;
  assert.ok(gaps(rs).every((g) => !g.intentional));
  rs[6].y = 7;
  sync(rs);
  assert.equal(rs[6].paredes[0].aberturas.length, 6);
  rs[2].largura += 0.2;
  push(rs, 2);
  sync(rs);
  assert.match(
    changeReport(levels, 0, rs, 2).join(" "),
    /Vizinhos deslocados \(3\).*mais 1.4 m²/,
  );
});
test("Bloco didático · numerar, revisar 14 pisos e 14 tetos e conservar os originais", () => {
  const levels = school();
  const count = (ls, kind) =>
    inspect(ls).filter((r) => r.items.some((t) => t.kind === kind)).length;
  for (const kind of ["Piso", "Teto"]) assert.equal(count(levels, kind), 14);
  const { next } = batch(levels, selectAll(levels), {
    link: "sim",
    number: true,
    keep: true,
    contact: "Exterior",
    wall: "Madeira",
  });
  for (const kind of ["Piso", "Teto", "Identificação", "Paredes"])
    assert.equal(count(next, kind), 0);
  assert.equal(next[2][5].nome, "Sala 306");
  assert.equal(next[0][0].paredes[1].externa, undefined);
  assert.ok(next[0][0].paredes[0].externa);
  assert.equal(levels[2][5].nome, "Sala 101");
  const { model } = energyModel(next);
  assert.equal(Object.keys(model.Space).length, 21);
  assert.equal(Object.keys(model["FenestrationSurface:Detailed"]).length, 90);
});
test("Uso por exceção · um lote preserva a sala protegida e aplica vidro apenas ao norte", () => {
  const levels = school(),
    r = levels[0][0];
  r.protegido = true;
  const { next } = batch(levels, selectAll(levels), {
    number: true,
    orientation: "N",
    contact: "Exterior",
    glass: { U: 4, SHGC: 0.5, TV: 0.7, origem: "Estimativa", fonte: "Ensaio" },
    use: { ...blankUse(), equip: 600 },
  });
  assert.deepEqual(next[0][0], r);
  assert.equal(next[0][1].paredes[0].aberturas[0].termica.U, 4);
  assert.equal(next[0][1].uso.equip, 600);
  assert.equal(next[0][1].paredes[2].aberturas[0].termica, undefined);
  assert.throws(() => batch(levels, selectAll(levels), { height: 1 }));
});
test("Biblioteca · contato térmico parcial com laje e cobertura independente", () => {
  const levels = [
    [create("Salão", 0, 0, 12, 8)],
    [create("Acervo", 0, 0, 6, 8)],
  ];
  assert.equal(surface(levels, 0, 0, true).linked, 0);
  assert.throws(() => energyModel(levels), /lajes/);
  const { next } = batch(levels, selectAll(levels), { link: "sim" });
  const up = surface(next, 0, 0, true),
    down = surface(next, 1, 0, false);
  assert.deepEqual(
    [up.linked, up.rest, down.linked, down.rest],
    [48, 48, 48, 0],
  );
  const faces = Object.values(
    energyModel(next).model["BuildingSurface:Detailed"],
  );
  assert.equal(faces.filter((a) => a.surface_type === "Ceiling").length, 1);
  assert.equal(faces.filter((a) => a.surface_type === "Roof").length, 2);
});
test("Laboratório · grelha sob a janela, exaustão e usos independentes", () => {
  const r = create("Lab A"),
    p = r.paredes[0];
  p.aberturas.push(
    { ...space(r, 0, "Janela"), x: 1, peitoril: 1.4 },
    { ...space(r, 0, "Grelha"), x: 1.3, peitoril: 0.3 },
  );
  assert.ok(valid(r));
  const net = opaque(8, 3.2, p.aberturas).reduce(
    (s, [, w, , h]) => s + w * h,
    0,
  );
  assert.ok(Math.abs(net - metrics(r).faces[0].opaca_m2) < 1e-6);
  p.aberturas[1].peitoril = 1;
  assert.ok(!valid(r));
  p.aberturas[1].peitoril = 0.3;
  r.uso = { ...blankUse(), exaustao: 600, equip: 1200 };
  const b = structuredClone(r);
  b.x = 8;
  b.nome = "Lab B";
  b.uso.equip = 500;
  b.uso.exaustao = 0;
  const levels = [[r, b]];
  sync(levels[0]);
  const data = exportProject({ levels, floor: 0, active: 0, clima: climate });
  assert.deepEqual(
    data.zonas.map((z) => [z.equip, z.exaustao]),
    [
      [1200, 600],
      [500, 0],
    ],
  );
  assert.deepEqual(readProject(JSON.stringify(data)).levels, levels);
  assert.match(JSON.stringify(data.revisao[0]), /reposição/);
  data.levels[0][0].uso.ar = -1;
  assert.throws(() => readProject(JSON.stringify(data)));
});
test("Estar e cozinha · um vão, uma zona térmica e dois espaços", () => {
  const a = create("Estar"),
    b = create("Cozinha", 8),
    levels = [[a, b]];
  a.paredes[1].aberturas.push({ ...space(a, 1, "Vão livre"), largura: 1.8 });
  sync(levels[0]);
  assert.equal(zonesReport(levels).length, 2);
  for (const r of [a, b]) r.uso = { ...blankUse(), zona: "Casa", pessoas: 2 };
  const [zone] = zonesReport(levels);
  assert.equal(zone.aberturas.length, 1);
  assert.equal(zone.aberturas[0].areaLivre, 3.78);
  assert.equal(zone.pessoas, 4);
  const { model } = energyModel(levels);
  assert.equal(Object.keys(model.Zone).length, 1);
  assert.equal(Object.keys(model.Space).length, 2);
  assert.equal(Object.keys(model.InternalMass).length, 1);
  b.uso.temperatura = 21;
  assert.throws(() => energyModel(levels), /incompatíveis/);
});
test("Dois quartos · o pico simultâneo difere da soma dos máximos e o CSV exige o mesmo ensaio", () => {
  const levels = [[create("A"), create("B", 10)]];
  const run = energyModel(levels);
  const keys = Object.keys(run.model["ZoneHVAC:IdealLoadsAirSystem"]);
  const header = [
    "Date/Time",
    ...keys.map(
      (t) =>
        t + ":Zone Ideal Loads Supply Air Total Cooling Rate [W](TimeStep)",
    ),
  ].join(",");
  const lines = Array.from({ length: 144 }, (_, i) => {
    const min = (i + 1) * 10;
    return (
      "01/21 " +
      Math.floor(min / 60) +
      ":" +
      (min % 60) +
      ":00," +
      (i === 1 ? "500,200" : "0,600")
    );
  });
  const csv = [header, ...lines].join("\n");
  const result = readCooling(csv, run);
  assert.deepEqual(
    result.map((x) => x.watts),
    [700, 500, 600],
  );
  assert.equal(result[1].name, id(0, 0) + " · A");
  assert.throws(
    () => readCooling(csv, energyModel(levels, { dry: 36 })),
    /incompatíveis/,
  );
  assert.throws(
    () => readCooling(csv.replace("500,200", "500,"), run),
    /Potência/,
  );
  assert.throws(() => readCooling(csv.replace("01/21", "01/22"), run), /Datas/);
  assert.throws(
    () => readCooling(csv.split("\n").slice(0, 30).join("\n"), run),
    /144/,
  );
});
test("Condições em lote afetam apenas as áreas sem laje e preservam exceções", () => {
  const levels = school();
  levels[2][0].protegido = true;
  const { next } = batch(levels, selectAll(levels), {
    link: "sim",
    piso: "Exterior",
    topo: "Laje com isolamento",
  });
  assert.equal(next[2][0].topo, "Laje exposta");
  assert.equal(next[2][1].topo, "Laje com isolamento");
  assert.equal(next[0][1].topo, "Laje exposta");
  assert.equal(next[1][1].piso, "Solo");
  assert.equal(next[0][1].piso, "Exterior");
  assert.equal(surface(next, 1, 1, false).linked, 56);
});
