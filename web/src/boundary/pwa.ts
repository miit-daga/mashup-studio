import { reportError } from "./log";

/**
 * Installs the offline cache (static/sw.js) once the page has loaded, so it never competes
 * with the page's own requests. Browsers without service workers simply skip it.
 */
export function registerServiceWorker(scriptUrl = "/sw.js"): void {
  if (!("serviceWorker" in navigator)) return;
  const register = (): void => {
    navigator.serviceWorker.register(scriptUrl).catch((error: unknown) => {
      reportError("installing the offline cache", error);
    });
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
