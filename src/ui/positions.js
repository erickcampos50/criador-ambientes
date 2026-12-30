export function coordinates(room, commit) {
  const dialog = document.createElement("dialog");
  dialog.innerHTML =
    '<form><h2>Posição em planta</h2><p>O canto frontal esquerdo é a origem do ambiente. X cresce para a direita e Y para os fundos.</p><div class="row"><label>X (m)<input name="x" type="number" step="0.001" required></label><label>Y (m)<input name="y" type="number" step="0.001" required></label></div><div class="row"><button type="button">Cancelar</button><button class="main">Aplicar</button></div></form>';
  const form = dialog.querySelector("form");
  for (const key of ["x", "y"]) form.elements[key].value = room[key];
  form.querySelector("button").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  form.onsubmit = (e) => {
    e.preventDefault();
    dialog.close();
    commit({
      x: form.elements.x.valueAsNumber,
      y: form.elements.y.valueAsNumber,
    });
  };
  document.body.append(dialog);
  dialog.showModal();
}
