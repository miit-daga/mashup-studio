import { find } from "../ui/dom";

/** Mobile menu and the "current section" marker in the nav. */

export function bindMenu(): void {
  const menu = find(document, "#menu", HTMLElement);
  const toggle = find(document, ".menu-toggle", HTMLButtonElement);
  const setMenu = (open: boolean): void => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    document.body.classList.toggle("menu-open", open);
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (open) {
      menu.hidden = false;
      requestAnimationFrame(() => {
        menu.classList.add("open");
      });
      menu.querySelector("a")?.focus({ preventScroll: true });
      return;
    }
    menu.classList.remove("open");
    setTimeout(() => {
      if (!menu.classList.contains("open")) menu.hidden = true;
    }, 200);
  };
  toggle.addEventListener("click", () => {
    setMenu(toggle.getAttribute("aria-expanded") !== "true");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.hidden === false) {
      setMenu(false);
      toggle.focus();
    }
  });
  menu.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a") !== null) setMenu(false);
  });
}

export function markCurrentSection(ids: readonly string[]): void {
  const links = [...document.querySelectorAll(".nav-links a")];
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const link of links) {
          if (link.getAttribute("href") === `#${entry.target.id}`)
            link.setAttribute("aria-current", "true");
          else link.removeAttribute("aria-current");
        }
      }
    },
    { rootMargin: "-45% 0px -50% 0px" },
  );
  for (const id of ids) {
    const section = document.getElementById(id);
    if (section !== null) observer.observe(section);
  }
}
