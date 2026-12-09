import Link from "next/link";
import { Brand } from "./brand";
import { FOOTER_LINKS } from "./nav-links";

const LINK =
  "flex min-h-11 items-center px-2 text-body-6 text-muted no-underline transition-colors duration-150 hover:text-fg";

/** Brand, the four site links and the copyright line, on every page but the studio. */
export function SiteFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-[calc(var(--container-site)+3rem)] flex-wrap items-center justify-between gap-6 border-line border-t px-6 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-sm:px-4">
      <Brand size={20} />
      <nav aria-label="Footer" className="-me-2 flex flex-wrap gap-2">
        {FOOTER_LINKS.map((link) => (
          <Link key={link.href} href={link.href} className={LINK}>
            {link.label}
          </Link>
        ))}
      </nav>
      <p className="basis-full text-body-6 text-faint">
        © 2026{" "}
        <a href="https://miitdaga.in" className="text-inherit underline underline-offset-3">
          Miit Daga
        </a>
        . All rights reserved.
      </p>
    </footer>
  );
}
