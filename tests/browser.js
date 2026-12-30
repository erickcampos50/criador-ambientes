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
  const info = () => t.locator("#info").innerText();
  const panel = () => t.locator("#panel").innerText();
  const open = async (obj) => {
    await t
      .locator("#local")
      .setInputFiles({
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
  await click("Editar parede da frente →");
  assert.match(await info(), /23,1 m²/);
  await click("+ Janela");
  await click("Propriedades térmicas ↗");
  await t.getByLabel("Fator solar SHGC").fill("0.44");
  await click("Aplicar");
  await click("+ Porta");
  await click("Propriedades térmicas ↗");
  await t.getByLabel("Espessura (mm)").fill("45");
  assert.match(await t.locator("#resT").innerText(), /2,1277/);
  await click("Aplicar");
  await click("Concluir");
  await click("Copiar vãos");
  await click("Fundos");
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
  await click("Vazio");
  await click("+ Sala");
  await click("Duplicar piso");
  await click("Transp.");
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
  await click("Exemplo 3 pisos");
  await t.setViewportSize({ width: 1366, height: 768 });
  await t.waitForTimeout(800);
  await screen("desktop");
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
  assert.deepEqual(errors, []);
  console.log(
    "OK · edição térmica, histórico, cópia, andares, persistência e planta",
  );
} finally {
  await browser.close();
}
