import { SiteNav } from "./site-nav";

/** Fixed over the page, centred; only the pill itself takes pointer input. */
export function SiteHeader() {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <SiteNav />
    </header>
  );
}
