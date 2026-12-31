import test from "node:test";
import assert from "node:assert/strict";
import { room, space } from "../src/domain/room.js";
import { energyModel, climate } from "../src/domain/energy.js";
import { estimate, outdoorGain } from "../src/domain/estimate.js";
import { blankUse, batch, id } from "../src/domain/review.js";
import {
  resolveUse,
  forCalculation,
  exposures,
} from "../src/domain/defaults.js";
import { exportProject, readProject } from "../src/domain/project.js";
import { sync } from "../src/domain/shared.js";
const make = (nome = "Quarto", w = 4, d = 3) => ({
  ...room(w, d, 2.7),
  nome,
  x: 0,
  y: 0,
});
const state = (...rs) => ({ levels: [rs], floor: 0, active: 0 });
test("Quarto · valores derivados não alteram o levantamento nem o JSON", () => {
  const r = make(),
    s = state(r),
    before = structuredClone(s);
  const a = estimate(s),
    run = energyModel(s.levels);
  assert.deepEqual(s, before);
  assert.ok(a.total > a.base && a.base > 0);
  assert.equal(a.parts.Pessoas, 162);
  assert.equal(a.parts.Iluminação, 60);
  assert.equal(run.model.People.PeopleP0R1.number_of_people, 2);
  assert.equal(run.model.Lights.LightsP0R1.lighting_level, 60);
  assert.equal(run.model["Schedule:Constant"].Met81.hourly_value, 81);
  assert.deepEqual(
    run.model["Schedule:Compact"].UseZ1.data.slice(2).map((v) => v.field),
    ["Until: 08:00", 1, "Until: 22:00", 0, "Until: 24:00", 1],
  );
  assert.equal(
    readProject(JSON.stringify(exportProject(s))).levels[0][0].uso,
    undefined,
  );
  const audit = exportProject(s).hipoteses.ambientes[0];
  assert.ok(audit.camposComPadrao.includes("pessoas"));
  assert.equal(audit.usoEfetivo.luz, 60);
});
test("Aula · recalcula por área, honra valores informados e zero explícito", () => {
  const r = make("Sala de aula", 8, 7);
  let { u } = resolveUse(r, climate);
  assert.deepEqual([u.pessoas, u.luz, u.equip, u.ar], [38, 504, 840, 580.32]);
  r.uso = {
    ...blankUse(),
    pessoas: 20,
    luz: 0,
    equip: null,
    ar: 0,
    inicio: 0,
    fim: 24,
    temperatura: 23,
  };
  r.largura = 6;
  const a = estimate(state(r));
  assert.deepEqual(
    [
      a.meta.u.equip,
      a.parts.Iluminação,
      a.parts.Pessoas,
      a.parts["Ar externo"],
    ],
    [630, 0, 2400, 0],
  );
  assert.ok(!a.meta.fallback.includes("ar"));
  assert.equal(a.meta.u.temperatura, 23);
  const { model } = energyModel([[r]]);
  assert.ok(!model.Lights && !model["DesignSpecification:OutdoorAir"]);
  assert.equal(model.ElectricEquipment.EquipP0R1.design_level, 630);
  r.uso.ar = null;
  assert.equal(resolveUse(r, climate).u.ar, 318.96);
});
test("Exposição só atua sobre faces pendentes, desconta vãos e preserva vizinhos", () => {
  const a = make(),
    b = make("Escritório");
  b.x = 4;
  a.paredes[3].contato = "Solo";
  a.paredes[2].aberturas.push(space(a, 2, "Janela"));
  sync([a, b]);
  const first = estimate(state(a, b));
  a.exposicao = exposures[2];
  const s = state(a, b),
    q = estimate(s);
  assert.deepEqual(q.meta.walls, [2]);
  assert.deepEqual(q.meta.internal, [0]);
  assert.ok(q.base < first.base);
  assert.ok(q.parts["Sol na fachada"] >= 400 * 1.5 * 1.1 * 0.75);
  const copy = forCalculation(s.levels, climate).levels[0][0];
  assert.equal(copy.paredes[3].contato, "Solo");
  assert.equal(copy.paredes[1].trechos[0].vizinho, 1);
  assert.equal(
    readProject(JSON.stringify(exportProject(s))).levels[0][0].exposicao,
    exposures[2],
  );
});
test("Laboratório e usos especiais sem dados não viram salas residenciais", () => {
  for (const name of [
    "Laboratório",
    "Centro cirúrgico",
    "Sala 101",
    "Cozinha",
  ]) {
    const r = make(name);
    assert.equal(estimate(state(r)).total, undefined);
    assert.throws(() => energyModel([[r]]), /equipamentos/);
    r.uso = {
      ...blankUse(),
      pessoas: 0,
      luz: 0,
      equip: 0,
      ar: 0,
      exaustao: 0,
      reposicao: 0,
    };
    assert.ok(estimate(state(r)).warnings.some((s) => s.startsWith("Parcial")));
  }
});
test("Sem climatização e bases conflitantes não recebem uma potência fictícia", () => {
  assert.equal(estimate(state(make("Corredor"))).total, undefined);
  const r = make(),
    s = state(r);
  s.levels.push([make()]);
  assert.match(estimate(s).blockers.join(" "), /lajes/);
});
test("Perfil em lote não copia medições nem altera salas protegidas", () => {
  const a = make(),
    b = make("Sala 102"),
    c = make("Sala 103");
  b.x = 4;
  c.x = 8;
  c.protegido = true;
  a.uso = { ...blankUse(), pessoas: 0 };
  const { next } = batch(
    [[a, b, c]],
    [0, 1, 2].map((n) => id(0, n)),
    { perfil: "Sala de aula" },
  );
  assert.equal(next[0][2].perfil, undefined);
  assert.equal(resolveUse(next[0][0], climate).u.pessoas, 0);
  assert.equal(resolveUse(next[0][1], climate).u.pessoas, 8);
});
test("Ar externo · proporcional à vazão, sem resfriamento negativo", () => {
  const u = { temperatura: 24, umidade: 55, ar: 100 };
  const q = outdoorGain(climate, u);
  assert.ok(q > 650 && q < 800);
  assert.equal(outdoorGain(climate, { ...u, ar: 200 }), 2 * q);
  assert.equal(outdoorGain({ ...climate, dry: 18, wet: 14 }, u), 0);
  assert.throws(() =>
    estimate({ ...state(make()), clima: { dry: 20, wet: 21 } }),
  );
});
