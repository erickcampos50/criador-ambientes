import { readProject } from "./domain/project.js";
import { validThermal, start } from "./domain/thermal.js";
const key = "vao.v5.";
function get(id) {
  const text = localStorage.getItem(key + id);
  return text ? JSON.parse(text) : null;
}
export function restore() {
  const text = localStorage.getItem(key + "draft");
  if (text) return readProject(text);
}
export function persist(project) {
  localStorage.setItem(
    key + "draft",
    JSON.stringify({ formato: "Vao/6", ...project }),
  );
}
export function library() {
  const records = get("catalog") ?? [];
  if (!Array.isArray(records)) throw Error("Biblioteca inválida");
  return records.filter(
    ({ name, kind, value }) =>
      typeof name === "string" &&
      ["Material", "Composição"].includes(kind) &&
      value &&
      validThermal(
        kind === "Material" ? { ...start("Parede"), camadas: [value] } : value,
        value.modelo === "Vidro" ? "Janela" : "Parede",
      ),
  );
}
export function storeItem(kind, name, value) {
  const records = library(),
    match = records.findIndex((a) => a.kind === kind && a.name === name);
  if (
    match >= 0 &&
    !confirm(
      "Atualizar este item na biblioteca? Os elementos já aplicados não mudam.",
    )
  )
    return false;
  if (match >= 0) records.splice(match, 1);
  records.push({ kind, name, value });
  localStorage.setItem(key + "catalog", JSON.stringify(records));
  return true;
}
export function forget(kind, name) {
  const records = library();
  localStorage.setItem(
    key + "catalog",
    JSON.stringify(records.filter((a) => a.kind !== kind || a.name !== name)),
  );
}
