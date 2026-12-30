import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
const read = (file) => readFile(file, "utf8");
const [page, css, license, bundle] = await Promise.all([
  read("src/page.html"),
  read("src/ui/style.css"),
  read("node_modules/three/LICENSE"),
  build({
    entryPoints: ["src/app.js"],
    bundle: true,
    minify: true,
    write: false,
    target: "es2022",
  }),
]);
if (!page.includes("/*CODE*/") || !page.includes("/*STYLE*/"))
  throw Error("Marcadores da página ausentes");
await writeFile(
  "index.html",
  page
    .replace("/*STYLE*/", () => css)
    .replace(
      "/*CODE*/",
      () =>
        "/*" +
        license +
        "*/\n" +
        bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
    ),
);
