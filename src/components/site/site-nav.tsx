"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/glass/button-link";
import { Surface } from "@/components/glass/surface";
import { Brand } from "./brand";
import { isCurrent, NAV_LINKS, type NavLink } from "./nav-links";

const MENU_ID = "site-menu";

/** Section links are plain anchors (same-page scroll); page links go through next/link. */
function NavAnchor({ link, className }: { readonly link: NavLink; readonly className: string }) {
  const current = isCurrent(link, usePathname());
  const props = { className, ...(current ? { "aria-current": "page" as const } : {}) };
  return link.href.includes("#") ? (
    <a href={link.href} {...props}>
      {link.label}
    </a>
  ) : (
    <Link href={link.href} {...props}>
      {link.label}
    </Link>
  );
}

/** Escape closes the menu and returns focus to its button; a press outside closes it too. */
function useDismiss(
  open: boolean,
  close: () => void,
  toggle: React.RefObject<HTMLButtonElement | null>,
  panel: React.RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    if (!open) return undefined;
    panel.current?.querySelector("a")?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      close();
      toggle.current?.focus();
    };
    const onPointer = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (panel.current?.contains(target) === true || toggle.current?.contains(target) === true)
        return;
      close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, close, toggle, panel]);
}

const LINK =
  "flex h-9 items-center rounded-pill px-3 text-title-4 text-muted no-underline transition-colors duration-150 hover:text-fg aria-[current=page]:bg-surface-2 aria-[current=page]:text-fg";
const MENU_LINK = "block py-2 text-heading-5 no-underline";
const BAR =
  "absolute inset-x-3.5 top-[21px] h-0.5 rounded-sm bg-current transition-transform duration-300 ease-out-soft";

/**
 * The floating glass nav pill. Below 768 px the links fold into a menu button; the menu is a
 * glass panel under the pill that exists only while open, so a closed menu can never cover
 * the page.
 */
export function SiteNav() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
  }, []);
  useDismiss(open, close, toggle, panel);

  return (
    <div className="pointer-events-auto relative max-md:w-full">
      <Surface className="flex items-center gap-1 rounded-pill p-1 max-md:justify-between">
        <nav aria-label="Main" className="contents">
          <Brand className="ps-2 pe-3" />
          <ul className="flex max-md:hidden">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <NavAnchor link={link} className={LINK} />
              </li>
            ))}
          </ul>
        </nav>
        <ButtonLink href="/studio/" variant="primary" size="sm" className="ms-1 max-md:hidden">
          Open the studio
        </ButtonLink>
        <button
          ref={toggle}
          type="button"
          className="relative size-11 rounded-pill text-fg md:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls={MENU_ID}
          onClick={() => {
            setOpen((was) => !was);
          }}
        >
          <span className={`${BAR} ${open ? "rotate-45" : "-translate-y-1"}`} />
          <span className={`${BAR} ${open ? "-rotate-45" : "translate-y-1"}`} />
        </button>
      </Surface>
      {open ? (
        <div ref={panel} id={MENU_ID} className="absolute inset-x-0 top-full mt-2 md:hidden">
          <Surface className="flex flex-col gap-6 overscroll-contain p-6">
            <nav aria-label="Menu" onClick={close}>
              <ul className="flex flex-col gap-1">
                {NAV_LINKS.map((link) => (
                  <li key={link.href}>
                    <NavAnchor link={link} className={MENU_LINK} />
                  </li>
                ))}
              </ul>
            </nav>
            <ButtonLink href="/studio/" variant="primary" className="self-start">
              Open the studio
            </ButtonLink>
          </Surface>
        </div>
      ) : null}
    </div>
  );
}
