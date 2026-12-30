import test from "node:test";
import assert from "node:assert/strict";
import { validThermal, start, result } from "../src/domain/thermal.js";
import { room, metrics, space, valid } from "../src/domain/room.js";
import { segments, totals, projection } from "../src/domain/geometry.js";
import {
  readProject,
  exportProject,
  historyStack,
} from "../src/domain/project.js";
const make = (x = 0, y = 0) => ({ ...room(), nome: "Sala 1", x, y });
const parse = (data) => readProject(JSON.stringify(data));
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " ≠ " + b);
test("V1 e V2 abrem, organizam coordenadas e exportam V5", () => {
  const old = { ...room(), nome: "Escritório" };
  const state = parse(old);
  assert.equal(state.levels[0][0].x, 0);
  const row = parse({ formato: "Vao/2", rooms: [old, old], active: 1 });
  assert.equal(row.levels[0][1].x, 5);
  assert.equal(exportProject(row).formato, "Vao/5");
  assert.deepEqual(parse(exportProject(row)), row);
});
test("Histórico preserva cópias profundas com limite e remove o futuro ao editar", () => {
  let h = historyStack(2),
    a = { r: make() };
  h.record({});
  h.record(a);
  a.r.nome = "novo";
  h.record(a);
  h.undo({});
  let before = h.undo(a);
  assert.equal(before.r.nome, "Sala 1");
  assert.equal(h.canUndo, false);
  assert.equal(h.redo(before).r.nome, "novo");
  h.record(a);
  assert.equal(h.canRedo, false);
});
test("Faces de fundos e esquerda invertem o eixo local dos vãos", () => {
  let a = make(),
    o = { tipo: "Janela", x: 0.2, altura: 1, largura: 1, peitoril: 1 };
  a.paredes[2].aberturas.push(o);
  a.paredes[3].aberturas.push(o);
  let rs = [a, make(3, 4), make(-5, 2)];
  for (let face of [2, 3]) {
    const [s] = segments(rs, 0, face);
    close(s.from, 0);
    close(s.until, 2);
    assert.deepEqual(s.openings, [1]);
  }
  assert.deepEqual(segments(rs, 0, 1), []);
});
test("Contato com dois vizinhos e alturas distintas conta apenas a área comum", () => {
  let a = make(),
    b = make(5, -2),
    c = make(5, 2);
  c.altura = 2.5;
  const parts = segments([a, b, c], 0, 1);
  assert.equal(parts.length, 2);
  close(parts[0].area + parts[1].area, 10.6);
  const t = totals([a, c]);
  close(t.divisorias, 5);
  close(t.perimetroBruto_m2, 18 * 5.3 - 10);
});
test("Projeção vertical desconta recuo, aceita piso vazio", () => {
  close(projection(make(), make(2, 2)), 6);
  assert.deepEqual(
    exportProject({ levels: [[], [make()]] }).resumo[0].sobreposicoes,
    [],
  );
});
test("Vãos não se sobrepõem, área opaca e azimute coerentes", () => {
  const r = make();
  r.azimute = 90;
  for (let k of ["Janela", "Porta"])
    r.paredes[0].aberturas.push(space(r, 0, k));
  assert(valid(r));
  const q = metrics(r);
  close(q.faces[0].opaca_m2, 10.46);
  assert.deepEqual(
    q.faces.map((f) => f.azimute),
    [90, 0, 270, 180],
  );
  r.paredes[0].aberturas[0].x = r.paredes[0].aberturas[1].x;
  assert(!valid(r));
});
test("U de porta com filme e capacidade por área em kJ/(m²·K)", () => {
  const door = start("Porta");
  let q = result(door, 1.89);
  close(q.R, 0.17 + 0.035 / 0.15);
  close(q.U, 1 / q.R);
  close(q.UA, 1.89 / q.R);
  close(q.C, 33.6);
  door.camadas.push({ ...door.camadas[0], modo: "Só resistência", R: 0.5 });
  q = result(door, 1);
  assert(q.incomplete);
  close(q.C, 33.6);
  close(q.R, 0.67 + 0.035 / 0.15);
});
test("Vidro não admite SHGC acima de um", () => {
  let t = start("Janela");
  assert(validThermal(t, "Janela"));
  t.SHGC = 1.1;
  assert(!validThermal(t, "Janela"));
});
test("Rejeita sala corrompida, sobreposição e termos inválidos antes de editar", () => {
  assert.throws(() => parse({ formato: "Vao/4", levels: [[make(), make()]] }));
  for (const change of [
    (r) => (r.paredes[2].contato = "inexistente"),
    (r) => (r.paredes[1].termica = { modelo: "Camadas" }),
    (r) => (r.paredes[2].aberturas = [null]),
    (r) => (r.altura = -1),
  ]) {
    const r = make();
    change(r);
    assert.throws(() => parse(r));
  }
});
