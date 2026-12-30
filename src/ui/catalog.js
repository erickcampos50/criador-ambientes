import { library, storeItem, forget } from "../storage.js";
import { validThermal, start } from "../domain/thermal.js";

// Library entries are copied, never linked to the current project.
export function mountCatalog(container, kind, type, read, apply) {
  const details = document.createElement("details");
  details.className = "catalog";
  details.innerHTML =
    "<summary>" +
    (kind === "Material" ? "Materiais salvos" : "Biblioteca de composições") +
    '</summary><select aria-label="Escolher item"></select><div class="row"><button type="button">Usar</button><button type="button">Excluir</button></div><label>Nome na biblioteca<input type="text" maxlength="80"></label><button type="button" class="item">Salvar ' +
    (kind === "Material" ? "material" : "composição") +
    '</button><small role="status">Itens neste navegador. Aplicar cria uma cópia.</small>';
  container.append(details);
  const [use, remove, save] = details.querySelectorAll("button"),
    select = details.querySelector("select"),
    name = details.querySelector("input"),
    status = details.querySelector("small");
  function guard(cb) {
    return () => {
      try {
        cb();
      } catch {
        status.textContent = "Armazenamento indisponível ou cheio.";
      }
    };
  }
  use.disabled = remove.disabled = true;
  let items = [];
  const refresh = guard(() => {
    items = library().filter(
      (a) =>
        a.kind === kind && (kind === "Material" || validThermal(a.value, type)),
    );
    select.replaceChildren(...items.map((a) => new Option(a.name, a.name)));
    use.disabled = remove.disabled = !items.length;
    if (!items.length) select.add(new Option("Nenhum item compatível", ""));
  });
  details.ontoggle = () => {
    if (details.open) refresh();
  };
  save.onclick = guard(() => {
    const title = name.value.trim(),
      value = read();
    if (!title) {
      status.textContent = "Informe o nome.";
      return;
    }
    if (
      !validThermal(
        kind === "Material" ? { ...start("Parede"), camadas: [value] } : value,
        type,
      )
    ) {
      status.textContent = "Confira os campos e a origem dos dados.";
      return;
    }
    if (storeItem(kind, title, value)) {
      refresh();
      select.value = title;
      status.textContent = "Salvo neste navegador.";
    }
  });
  use.onclick = () => {
    const item = items[select.selectedIndex];
    if (item) apply(structuredClone(item.value));
  };
  remove.onclick = guard(() => {
    if (confirm("Excluir " + select.value + " da biblioteca?")) {
      forget(kind, select.value);
      refresh();
      status.textContent = "Item excluído.";
    }
  });
}
