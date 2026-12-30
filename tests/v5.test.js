import test from "node:test";
import assert from "node:assert/strict";
import { polygon, room, metrics, valid } from "../src/domain/room.js";
import { area, points } from "../src/domain/footprint.js";
import { push, totals, projection, contacts } from "../src/domain/geometry.js";
import { readProject, exportProject } from "../src/domain/project.js";
import {
  sync,
  effective,
  prepareEdit,
  thermalParts,
  copySelection,
} from "../src/domain/shared.js";
import { start } from "../src/domain/thermal.js";
const shape = (f) => ({ ...polygon(f, 3), x: 0, y: 0, nome: f });
const rect = (x = 0, y = 0, w = 5, d = 4) => ({
  ...room(w, d, 3),
  x,
  y,
  nome: "Sala",
});
const door = () => ({
  tipo: "Porta",
  largura: 1,
  x: 0.5,
  peitoril: 0,
  altura: 2,
});
const roundtrip = (rs) =>
  readProject(
    JSON.stringify(exportProject({ levels: [rs], floor: 0, active: 0 })),
  ).levels[0];
test("L e U têm contorno único, perímetro e volume líquidos", () => {
  for (const [f, A, n, P] of [
    ["L", 24, 6, 24],
    ["U", 30, 8, 30],
  ]) {
    let r = shape(f);
    assert.equal(points(r).length, n);
    assert.equal(metrics(r).volume_m3, A * 3);
    assert.equal(metrics(r).faces.length, n);
    assert.equal(totals([r]).perimetroBruto_m2, P * 3);
    assert.equal(area(roundtrip([r])[0]), A);
    assert(valid(r));
    r.alaE = 6;
    assert(!valid(r));
  }
});
test("Encaixe em U toca três paredes e não colide com a caixa envolvente", () => {
  let rs = [shape("U"), rect(2, 3, 2, 3)];
  assert.equal(projection(...rs), 0);
  assert.equal(contacts(rs).length, 3);
  assert.equal(totals(rs).divisorias, 24);
  assert.equal(totals(rs).perimetroBruto_m2, 72);
  push(rs, 0);
  assert.deepEqual(rs[1], rect(2, 3, 2, 3));
  assert.equal(roundtrip(rs).length, 2);
});
test("Corredor em L desloca apenas o que interfere", () => {
  let rs = [shape("L"), rect(2, 3, 4, 3), rect(0, 2, 6, 1.5), rect(9, 10)];
  const original = structuredClone(rs[2]);
  push(rs, 2);
  assert.deepEqual(rs[2], original);
  assert.equal(rs[3].x, 9);
  assert.equal(rs[3].y, 10);
  for (const r of rs)
    for (const s of rs) if (r !== s) assert.equal(projection(r, s), 0);
});
test("Porta no recuo do U espelha, edita e exclui pelos dois lados", () => {
  let r = shape("U"),
    b = rect(2, 3, 2, 3),
    rs = [r, b];
  r.paredes[4].aberturas = [door()];
  assert.deepEqual(sync(rs), []);
  assert.equal(b.paredes[0].aberturas.length, 1);
  const c = structuredClone(b);
  c.paredes[0].aberturas[0].largura = 0.8;
  prepareEdit(rs, 1, 0, c);
  rs[1] = c;
  sync(rs);
  assert.equal(r.paredes[4].aberturas[0].largura, 0.8);
  assert.equal(r.paredes[4].aberturas[0].x, 0.7);
  const x = structuredClone(r);
  x.paredes[4].aberturas = [];
  prepareEdit(rs, 0, 4, x);
  rs[0] = x;
  sync(rs);
  assert.equal(c.paredes[0].aberturas.length, 0);
});
test("Composição compartilhada inverte camadas e filmes, sem contaminar o resto da parede", () => {
  const a = rect(),
    b = rect(5, 1, 3, 3);
  a.paredes[1].termica = start("Parede");
  a.paredes[1].aberturas = [{ ...door(), x: 1.5 }];
  const rs = [a, b];
  sync(rs);
  sync(rs);
  assert.equal(b.paredes[3].aberturas.length, 1);
  assert.equal(b.paredes[3].aberturas[0].x, 1.5);
  assert.equal(effective(b, 3).Rse, 0.13);
  assert.equal(effective(b, 3).camadas[0].nome, "Reboco interno");
  assert.equal(roundtrip(rs)[1].paredes[3].aberturas.length, 1);
  b.x = 7;
  sync(rs);
  assert.equal(b.paredes[3].aberturas.length, 0);
  assert.equal(effective(b, 3), undefined);
  assert.equal(a.paredes[1].aberturas.length, 1);
});
test("Vão cortado pelo limite de contato não é truncado", () => {
  const a = rect(),
    b = rect(5, 1);
  a.paredes[1].aberturas = [door()];
  assert(sync([a, b]).length);
  assert.equal(b.paredes[3].aberturas.length, 0);
  assert.deepEqual(a.paredes[1].aberturas[0], door());
});
test("Compatibilidade V4 e propriedades horizontais", () => {
  const a = rect();
  a.pisoTermico = start("Piso");
  a.tetoTermico = start("Cobertura");
  const r = readProject(JSON.stringify({ formato: "Vao/4", levels: [[a]] }));
  assert.deepEqual(roundtrip(r.levels[0])[0], a);
  a.tetoTermico.camadas[0].mm = 0;
  assert.throws(() => roundtrip([a]));
});
test("Cópia isolada preserva a porta e cópia do conjunto mantém apenas um vínculo", () => {
  const a = rect(),
    b = rect(5, 0);
  a.paredes[1].termica = start("Parede");
  a.paredes[1].aberturas = [door()];
  sync([a, b]);
  const [single] = copySelection([a, b], [1]);
  assert.equal(single.paredes[3].aberturas[0].espelho, undefined);
  assert.equal(single.paredes[3].termica.Rse, 0.13);
  const group = copySelection([a, b], [1, 0]);
  assert.deepEqual(sync(group), []);
  assert.equal(group[0].paredes[3].aberturas.length, 1);
  assert.equal(group[0].paredes[3].aberturas[0].espelho.sala, 1);
});
test("A ficha separa os trechos opacos conforme altura e composição do vizinho", () => {
  const a = rect(),
    b = rect(5, 1);
  b.altura = 2.5;
  a.paredes[1].termica = start("Parede");
  b.paredes[3].termica = { ...start("Parede"), modelo: "U global", U: 1.55 };
  b.paredes[3].revisao = 2;
  a.paredes[1].aberturas = [{ ...door(), x: 1.5 }];
  const rs = [a, b];
  assert.deepEqual(sync(rs), []);
  const [part, rest] = thermalParts(rs, 0, 1);
  assert.equal(part.area, 5.5);
  assert.equal(part.termica.U, 1.55);
  assert.equal(rest.area, 4.5);
  assert.equal(rest.termica.modelo, "Camadas");
  assert.equal(thermalParts(rs, 1, 3)[0].area, part.area);
});
test("Os dois lados sinalizam conflito até corrigir a abertura", () => {
  const a = rect(),
    b = rect(5, 1);
  a.paredes[1].aberturas = [door()];
  sync([a, b]);
  assert(a.paredes[1].trechos[0].conflito);
  assert(b.paredes[3].trechos[0].conflito);
  a.paredes[1].aberturas[0].x = 1.3;
  assert.deepEqual(sync([a, b]), []);
  assert(!b.paredes[3].trechos[0].conflito);
});
test("Reposicionamento em cadeia de uma fileira de salas e corredores", () => {
  const rs = Array.from({ length: 20 }, (_, i) =>
    rect((i % 5) * 5, Math.floor(i / 5) * 4),
  );
  rs.push(rect(0, 7, 25, 1.5));
  push(rs, 20);
  assert.equal(rs[20].y, 7);
  assert.equal(roundtrip(rs).length, 21);
  for (let i = 0; i < 20; i++) {
    assert.equal(rs[i].x, (i % 5) * 5);
    assert.equal(rs[i].y, [-1, 3, 8.5, 12.5][Math.floor(i / 5)]);
  }
});
