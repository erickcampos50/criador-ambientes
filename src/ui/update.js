// Preserve controls during a field change. Replacing the whole panel on blur
// removes the next input/button between pointerdown and click on mobile.
export function updatePanel(panel, html, keep) {
  if (!keep) {
    panel.innerHTML = html;
    panel.scrollTop = 0;
    return;
  }
  const next = document.createElement("template");
  next.innerHTML = html;
  function sync(current, fresh) {
    if (current.nodeName !== fresh.nodeName) {
      current.replaceWith(fresh);
      return;
    }
    if (current.nodeType === Node.TEXT_NODE) {
      if (current.data !== fresh.data) current.data = fresh.data;
      return;
    }
    if (current.nodeType === Node.ELEMENT_NODE) {
      if (
        current.outerHTML === fresh.outerHTML &&
        !current.querySelector("input,select") &&
        !current.matches("input,select")
      )
        return;
      for (const key of current.getAttributeNames())
        if (!fresh.hasAttribute(key)) current.removeAttribute(key);
      for (const key of fresh.getAttributeNames())
        if (current.getAttribute(key) !== fresh.getAttribute(key))
          current.setAttribute(key, fresh.getAttribute(key));
      if (fresh.matches("input,select")) {
        current.value = fresh.value;
        return;
      }
    }
    children(current, fresh);
  }
  function children(current, fresh) {
    const nodes = [...fresh.childNodes];
    nodes.forEach((node, index) => {
      const original = current.childNodes[index];
      if (original) sync(original, node);
      else current.append(node);
    });
    while (current.childNodes.length > nodes.length) current.lastChild.remove();
  }
  children(panel, next.content);
}
