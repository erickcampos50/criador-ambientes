import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { room, space } from "../src/domain/room.js";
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
  const dialog = t.locator("dialog[open]").last();
  const field = (key) => dialog.locator('[name="' + key + '"]');
  const checkWidth = async () =>
    assert(
      await dialog.evaluate((el) =>
        [el, el.querySelector(".formbody")].every(
          (a) => a.scrollWidth <= a.clientWidth + 2,
        ),
      ),
    );
  for (const width of [320, 390, 1280]) {
    await t.setViewportSize({ width, height: width === 320 ? 660 : 844 });
    await t.locator("#estimate").tap();
    await checkWidth();
    assert.ok(
      (await dialog.locator(".resultBox").innerText()).includes("BTU/h"),
    );
    await dialog.locator(".backbtn").tap();
  }
  await t.setViewportSize({ width: 390, height: 844 });
  await t.locator("#profile").selectOption("Sala de aula");
  await t.locator("#estimate").tap();
  const calc = dialog.locator(".resultBox");
  const base = await calc.innerText();
  await click("Com sol");
  assert.notEqual(await calc.innerText(), base);
  await t.locator("#adjust summary").tap();
  await field("pessoas").fill("0");
  await field("ar").fill("0");
  await field("exposicao").selectOption("Frente e faces com janela");
  await click("Salvar ajustes no projeto");
  const rapid = (await snapshot()).levels[0][0];
  assert.equal(rapid.uso.pessoas, 0);
  assert.equal(rapid.uso.ar, 0);
  assert.equal(rapid.exposicao, "Frente e faces com janela");
  assert.ok(rapid.uso.luz == null);
  await click("Desfazer");
  assert.equal((await snapshot()).levels[0][0].uso, undefined);
  await t.locator("#profile").selectOption("Laboratório");
  await t.locator("#estimate").tap();
  assert.match(await dialog.innerText(), /equipamentos/);
  assert.doesNotMatch(await calc.innerText(), /BTU/);
  await dialog.locator("[data-goto=usage]").tap();
  await field("equip").fill("600");
  await dialog.locator(".backbtn").tap();
  await click("Desfazer");
  await click("Desfazer");
  await click("Vistoria rápida");
  await field("nome").fill("Quarto");
  await field("largura").fill("3.6");
  await field("profundidade").fill("3.2");
  await field("altura").fill("2.7");
  await field("azimute").fill("270");
  await t.locator("#neighbors summary").tap();
  await field("wall0").selectOption("Exterior");
  await field("piso").selectOption("Solo");
  await t.locator(".plus-open").tap();
  await field("o0-fonteMedida").selectOption("Projeto");
  await t.locator("#provenance > summary").tap();
  await field("todas").selectOption("Medido");
  await screen("vistoria");
  await checkWidth();
  await click("Salvar vistoria");
  await click("Uso e zona");
  await t.locator("#operations summary").tap();
  await field("zona").fill("Dormitórios");
  await field("estado").selectOption("Climatizado");
  for (const [k, v] of Object.entries({
    pessoas: 2,
    luz: 90,
    equip: 200,
    ar: 40,
    temperatura: 24,
    umidade: 55,
    inicio: 7,
    fim: 19,
    exaustao: 0,
    reposicao: 0,
  }))
    await field(k).fill(String(v));
  await checkWidth();
  await click("Aplicar");
  await t.locator("#review").tap();
  await t.locator("#all").tap();
  await screen("revisao");
  await checkWidth();
  await click("Editar em lote (1)");
  assert.ok(await t.locator("#selection").isHidden());
  await click("Seleção");
  assert.ok(await t.locator("[data-select]").isChecked());
  await click("Editar em lote (1)");
  await field("number").check();
  await field("prefix").fill("Dormitório");
  await click("Conferir e aplicar");
  const before = await snapshot();
  const r = before.levels[0][0];
  assert.equal(r.nome, "Dormitório 101");
  assert.equal(r.fontes.largura, "Medido");
  assert.equal(r.paredes[0].aberturas[0].fonteMedida, "Projeto");
  assert.equal(before.zonas[0].pessoas, 2);
  await t.locator("#review").tap();
  await t.locator("#energy").tap();
  await field("ack").check();
  await checkWidth();
  const wait = t.waitForEvent("download");
  await click("Baixar epJSON");
  const download = await wait;
  const dir = await mkdtemp(resolve(tmpdir(), "vao-"));
  try {
    const file = resolve(dir, "vao.epJSON");
    await download.saveAs(file);
    assert.ok(
      Math.abs(JSON.parse(await readFile(file)).Zone.Z1.floor_area - 11.52) <
        1e-6,
    );
    if (process.env.ENERGYPLUS) {
      execFileSync(process.env.ENERGYPLUS, ["-d", dir, file]);
      assert.match(
        await readFile(resolve(dir, "eplusout.err"), "utf8"),
        /Completed Successfully-- 0 Warning; 0 Severe/,
      );
      const upload = () =>
        t.locator("#resultCSV").setInputFiles(resolve(dir, "eplusout.csv"));
      await upload();
      await t
        .locator("#peaks")
        .getByText("Dormitórios", { exact: false })
        .waitFor();
      await t.locator("#peaks").scrollIntoViewIfNeeded();
      await screen("resultado");
      await field("dry").fill("36");
      await field("dry").blur();
      await upload();
      await dialog.getByText(/Colunas incompatíveis/).waitFor();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  await dialog.locator(".backbtn").tap();
  await dialog.locator(".backbtn").tap();
  const state = await snapshot();
  assert.equal(readProject(JSON.stringify(state)).clima.dry, 35);
  const a = { ...room(), x: 0, y: 0, nome: "A" },
    b = { ...room(), x: 5.01, y: 0, nome: "B" };
  a.paredes[1].aberturas.push(space(a, 1, "Porta"));
  await open({ formato: "Vao/6", levels: [[a, b]] });
  await t.locator("#review").tap();
  await t.locator("[data-gap]").first().tap();
  assert.equal(
    (await snapshot()).revisao[0].pendencias.some(
      (p) => p.kind === "Geometria",
    ),
    false,
  );
  await t.locator("#review").tap();
  await t.locator("[data-snap]").last().tap();
  assert.equal((await snapshot()).levels[0][1].paredes[3].aberturas.length, 1);
  const library = {
    ...room(12, 8),
    nome: "Biblioteca",
    x: 0,
    y: 0,
    topo: "Laje exposta",
  };
  const books = { ...room(6, 8), nome: "Acervo", x: 0, y: 0 };
  await open({ formato: "Vao/6", levels: [[library], [books]] });
  await click("Sala");
  await click("Ficha");
  await t.locator("#vertical").tap();
  await click("Composição da laje entre pisos");
  await click("Aplicar");
  const saved = await snapshot();
  assert.equal(saved.revisao[0].teto.linked, 48);
  assert.equal(saved.revisao[0].teto.rest, 48);
  assert.ok(saved.levels[0][0].lajeTermica);
  await click("Pavimento");
  await t.locator("#floorChoice").selectOption("1");
  await click("Andares");
  await click("Duplicar piso");
  const floors = await snapshot();
  assert.equal(floors.levels[2][0].nome, "Acervo 301");
  assert.equal(floors.revisao[2].piso.linked, 48);
  await click("Desfazer");
  assert.equal((await snapshot()).levels.length, 2);
  // Navigation should never mutate the model.
  const beforeSearch = await snapshot();
  await t.keyboard.press("Control+k");
  const query = t.locator(".picker[open] input");
  await query.fill("acervo");
  await query.press("Enter");
  assert.equal(await t.locator("#heading b").innerText(), "Acervo");
  await click("Recolher painel");
  const size = () => t.locator("main").getAttribute("data-size");
  assert.equal(await size(), "0");
  assert.ok(await t.locator("#panel").isHidden());
  await click("Restaurar painel");
  const grip = await t.locator("#grip").boundingBox();
  await t.mouse.move(grip.x + 80, grip.y + 7);
  await t.mouse.down();
  await t.mouse.move(grip.x + 80, grip.y - 95, { steps: 5 });
  await t.mouse.up();
  assert.equal(await size(), "2");
  await t.keyboard.press("Escape");
  assert.equal(await size(), "1");
  const search = async (value) => {
    await click("Buscar comandos e ambientes");
    await query.fill(value);
    await query.press("Enter");
  };
  await search("orientacao");
  assert.equal(await t.locator("#label").inputValue(), "Acervo");
  await search("brise");
  assert.ok(await t.locator('[data-section="2"]').isVisible());
  await search("janela");
  assert.ok(await t.locator('[data-section="0"]').isVisible());
  assert.deepEqual((await snapshot()).levels, beforeSearch.levels);
  await click("Projeto");
  await click("Exemplo 3 pisos");
  await t.locator("#roomFilter").fill("corredor");
  assert.equal(await t.locator("[data-listroom]:visible").count(), 1);
  await t.setViewportSize({ width: 320, height: 660 });
  const noOverflow = () =>
    t
      .locator("#panel")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth,
      );
  assert.ok(await noOverflow());
  await click("Andares");
  assert.ok(await noOverflow());
  await click("Sala");
  await click("Paredes");
  assert.ok(await noOverflow());
  await click("Detalhes");
  assert.ok(await noOverflow());
  await click("Sala");
  await t.setViewportSize({ width: 390, height: 348 });
  await t.getByLabel("Largura (m)").focus();
  assert.ok((await t.locator("#panel").boundingBox()).height > 150);
  assert.deepEqual(errors, []);
  console.log(
    "OK · vistoria, uso, lote, exportação, encaixe" +
      (process.env.ENERGYPLUS ? ", simulação e validação do CSV" : ""),
  );
} finally {
  await browser.close();
}
