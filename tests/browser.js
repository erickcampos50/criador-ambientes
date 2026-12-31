import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readProject } from "../src/domain/project.js";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
  args: [
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
  ],
});
try {
  const t = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    acceptDownloads: true,
  });
  t.setDefaultTimeout(6000);
  const errors = [];
  t.on("pageerror", (e) => {
    console.error(e);
    errors.push(e);
  });
  t.on("dialog", (d) => d.accept());
  const click = (name) =>
    t.getByRole("button", { name, exact: true }).first().tap();
  const face = async (name) => {
    const choice = t.locator("#faceChoice");
    const labels = await choice.locator("option").allTextContents();
    await choice.selectOption({
      label: labels.find((v) => v.startsWith(name + " ·")),
    });
  };
  const info = () => t.locator("#info").innerText();
  const panel = () => t.locator("#panel").innerText();
  const open = async (obj) => {
    await t.locator("#local").setInputFiles({
      name: "teste.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(obj)),
    });
  };
  const snapshot = async () => {
    const waiting = t.waitForEvent("download");
    await click("Salvar");
    const d = await waiting;
    return JSON.parse(await readFile(await d.path(), "utf8"));
  };
  const screen = async (name) => {
    if (process.env.SHOTS)
      await t.screenshot({ path: resolve(process.env.SHOTS, name + ".png") });
  };
  await t.goto(pathToFileURL(resolve("index.html")).href);
  assert.equal(await t.locator("#styleBtn").count(), 0);
  assert.match(await info(), /20 m²/);
  const dims = t.locator("#panel input[type=number]");
  await dims.nth(0).fill("5.5");
  await dims.nth(1).tap();
  assert.equal(
    await dims.nth(1).evaluate((el) => el === document.activeElement),
    true,
  );
  await dims.nth(1).fill("4.2");
  await click("Paredes");
  await face("Frente");
  assert.match(await info(), /23,1 m²/);
  await click("+ Janela");
  await click("Propriedades térmicas ↗");
  await t.getByLabel("Fator solar SHGC").fill("0.44");
  await click("Aplicar");
  await click("Concluir");
  await click("+ Porta");
  await click("Propriedades térmicas ↗");
  await t.getByLabel("Espessura (mm)").fill("45");
  assert.match(await t.locator("#resT").innerText(), /2,1277/);
  await click("Aplicar");
  await click("Concluir");
  await click("Detalhes");
  await click("Copiar vãos");
  await face("Fundos");
  await click("Colar vãos");
  await click("Brise");
  await click("Ficha");
  assert.match(await panel(), /SHGC 0,44/);
  assert.match(await panel(), /Brise/);
  await click("Pavimento");
  await click("Duplicar");
  await t.locator("#check0").check();
  await t
    .locator("#panel button")
    .filter({ hasText: "1 · Sala" })
    .first()
    .tap();
  assert.equal(await t.locator("#check0").isChecked(), true);
  await click("Andares");
  await click("Só marcados");
  let data = await snapshot();
  assert.deepEqual(
    data.levels.map((r) => r.length),
    [2, 1],
  );
  assert.equal(data.levels[1][0].paredes[2].aberturas[0].termica.SHGC, 0.44);
  await click("Desfazer");
  assert.equal((await snapshot()).levels.length, 1);
  await click("Refazer");
  assert.equal((await snapshot()).levels.length, 2);
  await click("Andares");
  await click("Vazio");
  await click("+ Sala");
  await click("Andares");
  await click("Duplicar piso");
  await click("Andares");
  await click("Transp.");
  await click("Projeto");
  await click("Exemplo 3 pisos");
  assert.match(await info(), /315 m²/);
  await click("Mover na planta");
  await screen("plan");
  let g = t.locator('[data-r="1"]');
  await g.tap();
  await click("Desfazer");
  assert.equal((await snapshot()).levels.length, 4);
  await click("Refazer");
  if (!(await t.locator("[data-r]").count())) await click("Mover na planta");
  let rect = await t.locator('[data-r="1"]').boundingBox();
  await t.mouse.move(rect.x + 15, rect.y + 15);
  await t.mouse.down();
  await t.mouse.move(rect.x + 55, rect.y + 15, { steps: 6 });
  await t.mouse.up();
  let changed = await snapshot();
  assert.notEqual(changed.levels[0][1].x, 5);
  readProject(JSON.stringify(changed));
  await click("Desfazer");
  await open(data);
  await t.getByText("Projeto aberto", { exact: true }).waitFor();
  assert.deepEqual((await snapshot()).levels, data.levels);
  const invalid = structuredClone(data);
  invalid.levels[0][0].paredes[3].contato = "<bad>";
  await open(invalid);
  await t.getByText(/Arquivo inválido/).waitFor();
  assert.deepEqual((await snapshot()).levels, data.levels);
  await click("Projeto");
  await click("Exemplo 3 pisos");
  await t.setViewportSize({ width: 1366, height: 768 });
  await t.waitForTimeout(800);
  await screen("desktop");
  await click("Andares");
  await click("Isolar");
  await click("Mover na planta");
  await screen("wide");
  await t.setViewportSize({ width: 360, height: 780 });
  await t.waitForTimeout(300);
  await screen("small");
  assert.equal(
    await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  await t.evaluate(() => localStorage.clear());
  await t.reload();
  await click("Pavimento");
  await click("+ U");
  await click("Mover na planta");
  await screen("newplan");
  await click("Editar nº 2");
  assert.match(await info(), /30 m²/);
  await t.getByLabel("Ala esq. (m)").fill("1.5");
  await t.getByLabel("Ala esq. (m)").blur();
  assert.match(await info(), /28,5 m²/);
  await screen("U");
  await click("Piso e norte");
  await click("Piso · propriedades térmicas ↗");
  await t.locator("#composition summary").tap();
  await t.locator("#composition input").fill("Laje teste");
  await click("Salvar composição");
  await t.locator('[data-layer="0"] > summary').tap();
  await t.locator('[data-library="0"] summary').tap();
  await t.locator('[data-library="0"] input').fill("Concreto teste");
  await click("Salvar material");
  await click("Aplicar");
  await click("Sala");
  await click("Cobertura");
  await click("Cobertura · propriedades térmicas ↗");
  await t.locator("#composition summary").tap();
  await t.locator("#composition button").first().tap();
  await t.locator('[data-layer="1"] > summary').tap();
  await t.locator('[data-library="1"] summary').tap();
  await t.locator('[data-library="1"] button').first().tap();
  await click("Aplicar");
  let u = (await snapshot()).levels[0][1];
  assert.equal(u.tetoTermico.camadas[1].nome, "Laje");
  assert.equal(u.pisoTermico.camadas[1].nome, "Contrapiso");
  await t.reload();
  await t.getByText("Rascunho restaurado").waitFor();
  assert.deepEqual((await snapshot()).levels[0][1], u);
  await click("Editar nº 2");
  await click("Paredes");
  await face("Esquerda");
  await click("+ Porta");
  await click("Concluir");
  await click("Detalhes");
  await click("Propriedades térmicas ↗");
  await click("Aplicar");
  await click("Pavimento");
  const sh = await snapshot();
  assert.equal(sh.levels[0][0].paredes[1].aberturas.length, 1);
  await t
    .locator("#panel button")
    .filter({ hasText: "1 · Sala" })
    .first()
    .tap();
  await click("Editar nº 1");
  await click("Sala");
  await click("Paredes");
  await face("Direita");
  await t.locator('[data-part="1"]').tap();
  await t.getByText(/Porta 1 · vinculada/).tap();
  await t.getByLabel("Largura (m)").fill("0.8");
  await t.getByLabel("Largura (m)").blur();
  assert.equal(
    (await snapshot()).levels[0][1].paredes[7].aberturas[0].largura,
    0.8,
  );
  await click("Excluir");
  assert.equal((await snapshot()).levels[0][1].paredes[7].aberturas.length, 0);
  await click("Desfazer");
  assert.equal((await snapshot()).levels[0][1].paredes[7].aberturas.length, 1);
  await click("Pavimento");
  await t
    .locator("#panel button")
    .filter({ hasText: "2 · Sala em U" })
    .first()
    .tap();
  await click("Editar nº 2");
  await click("Paredes");
  await face("Recuo");
  await click("Detalhes");
  await click("Encaixar sala no recuo");
  const packed = await snapshot();
  assert.equal(packed.levels[0][2].largura, 2.5);
  assert.equal(packed.levels[0][2].profundidade, 3);
  assert.equal(packed.resumo[0].paredes.length, 4);
  await click("Mover na planta");
  await screen("encaixe");
  await click("Editar nº 3");
  await click("Ficha");
  await screen("ficha");
  await click("Pavimento");
  await click("Andares");
  await click("Duplicar piso");
  assert.equal((await snapshot()).resumo[1].area, 56);
  await t.evaluate(() => localStorage.clear());
  await t.reload();
  await click("Paredes");
  await face("Frente");
  await screen("parede51");
  await click("+ Vão livre");
  assert.doesNotMatch(await panel(), /Propriedades térmicas/);
  await screen("livre51");
  await click("Abrir toda a face");
  await click("Concluir");
  await click("Detalhes");
  await click("Adicionar sala nesta parede");
  await t
    .locator("#panel button")
    .filter({ hasText: "1 · Sala" })
    .first()
    .tap();
  await click("Editar nº 1");
  await click("Paredes");
  await face("Frente");
  assert.match(await panel(), /Vão não sincronizado/);
  await t.locator('[data-part="1"]').tap();
  await t.getByText(/Vão livre 1/).tap();
  const fillField = async (label, value) => {
    const field = t.getByLabel(label, { exact: true });
    await field.fill(value);
    await field.blur();
  };
  await click("Passa-pratos");
  assert.match(await panel(), /Área livre · 5 m²/);
  await click("Abrir trecho com nº 2 · 4 × 2,8 m");
  await click("Ficha");
  assert.match(await panel(), /Área livre permanente · 11,2 m²/);
  let saved = await snapshot();
  assert.equal(saved.resumo[0].areaLivre_m2, 11.2);
  assert.equal(saved.levels[0][1].paredes[2].aberturas[0].tipo, "Vão livre");
  await click("Sala");
  await click("Paredes");
  await face("Direita");
  await click("Detalhes");
  await click("Propriedades térmicas ↗");
  await click("+ Camada");
  const added = t.locator("[data-layer]").last();
  assert.ok(await added.evaluate((el) => el.open));
  await added.getByLabel("Espessura (mm)").fill("75");
  assert.match(await added.locator(":scope > summary").innerText(), /75 mm/);
  await added.getByRole("button", { name: "Retirar" }).tap();
  await t.getByText("Modelos de parede").tap();
  await click("Drywall com lã mineral");
  await click("Aplicar");
  await click("Inserir");
  await click("+ Grelha");
  await fillField("Área livre (%)", "40");
  await click("Concluir");
  await click("+ Cobogó");
  await click("Concluir");
  await click("Sala");
  await click("Cobertura");
  await t
    .getByRole("combobox", { name: "Acima do ambiente", exact: true })
    .selectOption("Telhado");
  await t
    .getByRole("combobox", { name: "Telha", exact: true })
    .selectOption("Cerâmica");
  await t
    .getByRole("combobox", { name: "Fechamento", exact: true })
    .selectOption("Forro de gesso");
  await screen("cobertura51");
  await click("Cobertura · propriedades térmicas ↗");
  await click("Aplicar");
  saved = await snapshot();
  const ref = saved.levels[0][0];
  assert.equal(ref.topo, "Forro de gesso + telha cerâmica");
  assert.equal(ref.tetoTermico.camadas[0].nome, "Telha cerâmica");
  assert.equal(ref.paredes[1].termica.camadas[1].nome, "Lã mineral");
  assert.equal(ref.paredes[1].aberturas[0].livrePct, 40);
  assert.equal(ref.paredes[1].aberturas[1].tipo, "Cobogó");
  await t
    .getByRole("combobox", { name: "Fechamento", exact: true })
    .selectOption("Sem forro");
  assert.equal((await snapshot()).levels[0][0].tetoTermico, undefined);
  await click("Desfazer");
  await t.reload();
  await t.getByText("Rascunho restaurado").waitFor();
  assert.deepEqual((await snapshot()).levels, saved.levels);
  assert.deepEqual(errors, []);
  console.log(
    "OK · edição térmica, histórico, cópia, andares, persistência e planta",
  );
} finally {
  await browser.close();
}
