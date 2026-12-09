/** The first focusable element on every page: jumps past the nav to `<main id="main">`. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="fixed start-4 top-4 z-100 -translate-y-[200%] rounded-pill bg-fg px-4 py-2 text-button-sm text-ground focus:translate-y-0"
    >
      Skip to content
    </a>
  );
}
