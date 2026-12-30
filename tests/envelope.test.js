import test from "node:test";
import assert from "node:assert/strict";
import { room, metrics, space, valid } from "../src/domain/room.js";
import { readProject, exportProject } from "../src/domain/project.js";
import { sync, prepareEdit, thermalParts } from "../src/domain/shared.js";
import { openArea } from "../src/domain/openings.js";
import {
  roofData,
  roofs,
  pitched,
  wallExamples,
  wallData,
} from "../src/domain/constructions.js";
import { validThermal, result } from "../src/domain/thermal.js";
const make = (x = 0, y = 0) => ({ ...room(), x, y, nome: "Sala" });
const project = (rs) => exportProject({ levels: [rs], floor: 0, active: 0 });
const load = (rs) => readProject(JSON.stringify(project(rs))).levels[0];
test("Vão livre de parede inteira se vincula sem montantes ou verga e não duplica área livre", () => {
  const a = make(),
    b = make(5),
    rs = [a, b];
  const o = { ...space(a, 1, "Vão livre"), x: 0, altura: 2.8, largura: 4 };
  a.paredes[1].aberturas = [o];
  assert(valid(a));
  assert.deepEqual(sync(rs), []);
  assert.equal(metrics(a).faces[1].opaca_m2, 0);
  assert.equal(metrics(b).faces[3].livre_m2, 11.2);
  assert.equal(project(rs).resumo[0].areaLivre_m2, 11.2);
  assert.equal(thermalParts(rs, 0, 1)[0].area, 0);
  const restored = load(rs);
  const copy = structuredClone(restored[1]);
  copy.paredes[3].aberturas[0].largura = 2;
  prepareEdit(restored, 1, 3, copy);
  restored[1] = copy;
  assert.deepEqual(sync(restored), []);
  assert.equal(restored[0].paredes[1].aberturas[0].x, 2);
  assert.equal(project(restored).resumo[0].areaLivre_m2, 5.6);
});
test("Passa-pratos não aceita composição de porta nem ultrapassa a parede", () => {
  const r = make(),
    o = { ...space(r, 0, "Vão livre"), altura: 1, peitoril: 1.1 };
  r.paredes[0].aberturas = [o];
  assert.equal(load([r])[0].paredes[0].aberturas[0].peitoril, 1.1);
  o.termica = wallData("Drywall");
  assert.throws(() => load([r]));
  delete o.termica;
  o.peitoril = 1.81;
  assert(!valid(r));
  o.peitoril = 0;
  o.x = -0.1;
  assert(!valid(r));
});
test("Grelha e cobogó descontam toda a peça da alvenaria e só a fração aberta entra na área livre", () => {
  for (const tipo of ["Grelha", "Cobogó"]) {
    const r = make();
    const o = {
      ...space(r, 0, tipo),
      x: 0.25,
      largura: 1,
      altura: 0.5,
      livrePct: 30,
    };
    r.paredes[0].aberturas = [o];
    assert.equal(openArea(o), 0.15);
    const f = metrics(load([r])[0]).faces[0];
    assert.equal(f.opaca_m2, 13.5);
    assert.equal(f.livre_m2, 0.15);
    for (const v of [0, 100.01, null, undefined]) {
      o.livrePct = v;
      assert(!valid(r));
    }
  }
});
test("Vão acima do pé-direito adjacente gera aviso e mantém as medidas", () => {
  const a = make(),
    b = make(5);
  b.altura = 2.5;
  a.paredes[1].aberturas = [{ ...space(a, 1, "Vão livre"), altura: 2.8 }];
  assert.equal(sync([a, b]).length, 1);
  assert.equal(b.paredes[3].aberturas.length, 0);
  assert.equal(a.paredes[1].aberturas[0].altura, 2.8);
});
test("Todas as combinações de cobertura são editáveis e aceitam o JSON anterior", () => {
  assert.equal(Object.keys(pitched).length, 20);
  assert(roofs.includes("Forro PVC + telha de fibrocimento"));
  for (const topo of roofs) {
    const r = make();
    r.topo = topo;
    r.tetoTermico = roofData(topo);
    assert(validThermal(r.tetoTermico, "Cobertura"));
    assert.deepEqual(load([r])[0], r);
    assert(result(r.tetoTermico, 20).U > 0);
  }
  assert.equal(roofData("Sem forro + telha metálica").camadas.length, 1);
  assert.equal(roofData("Laje + telha sanduíche com EPS").camadas.length, 5);
});
test("Modelos de parede geram cópias isoladas e identificadas como exemplos", () => {
  for (const name of Object.keys(wallExamples)) {
    const d = wallData(name);
    assert.equal(d.origem, "Exemplo");
    assert.equal(d.fonte, "");
    assert(!validThermal({ ...d, origem: "Ensaio" }, "Parede"));
    assert(validThermal(d, "Parede"));
    assert(result(d, 20).UA > 0);
    d.camadas[0].mm = 0;
    assert(wallData(name).camadas[0].mm > 0);
  }
});
