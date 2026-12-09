/** Typed DOM lookups: a missing element is a broken page, so it throws instead of returning null. */

type Constructor<T> = abstract new (...args: never[]) => T;

export function find<T extends Element>(
  root: ParentNode,
  selector: string,
  type: Constructor<T>,
): T {
  const found = root.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`Missing element ${selector}`);
  return found;
}

export function findAll<T extends Element>(
  root: ParentNode,
  selector: string,
  type: Constructor<T>,
): T[] {
  return [...root.querySelectorAll(selector)].filter((node): node is T => node instanceof type);
}

export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text: string | null = null,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== "") node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}

export function cloneTemplate(id: string): HTMLElement {
  const template = find(document, `#${id}`, HTMLTemplateElement);
  const first = template.content.firstElementChild?.cloneNode(true);
  if (!(first instanceof HTMLElement)) throw new Error(`Empty template ${id}`);
  return first;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string): void {
  for (const old of document.querySelectorAll(".toast")) old.remove();
  const box = make("div", "toast", message);
  box.setAttribute("role", "alert");
  document.body.append(box);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.remove();
  }, 6000);
}
