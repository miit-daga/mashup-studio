import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

interface RouteOptions {
  readonly swSrc?: string;
  readonly globPatterns?: readonly string[];
  readonly esbuildOptions?: { readonly define?: Readonly<Record<string, string>> };
}

const serwistRoute = vi.hoisted(() => {
  const captured: { options: RouteOptions } = { options: {} };
  return captured;
});

vi.mock("@serwist/turbopack", () => ({
  createSerwistRoute: (options: RouteOptions) => {
    serwistRoute.options = options;
    return {};
  },
}));
vi.mock("@serwist/turbopack/react", () => ({
  SerwistProvider: (props: {
    swUrl: string;
    reloadOnOnline: boolean;
    disable: boolean;
    children: ReactNode;
  }) => (
    <div
      data-sw-url={props.swUrl}
      data-reload-on-online={String(props.reloadOnOnline)}
      data-disabled={String(props.disable)}
    >
      {props.children}
    </div>
  ),
}));
vi.mock("geist/font/sans", () => ({ GeistSans: { variable: "font-geist-sans" } }));
vi.mock("geist/font/mono", () => ({ GeistMono: { variable: "font-geist-mono" } }));
vi.mock("@vercel/analytics/next", () => ({ Analytics: () => <i data-analytics /> }));
vi.mock("@vercel/speed-insights/next", () => ({ SpeedInsights: () => <i data-speed /> }));

async function page(): Promise<string> {
  const { default: RootLayout } = await import("./layout");
  return renderToStaticMarkup(
    <RootLayout>
      <main id="main">Page</main>
    </RootLayout>,
  );
}

describe("root layout", () => {
  it("renders an English dark page with both Geist fonts", async () => {
    expect(await page()).toMatch(
      /^<html lang="en" class="dark font-geist-sans font-geist-mono"><head><\/head><body>/,
    );
  });

  it("starts with the skip link, then the backdrop, then the page", async () => {
    const html = await page();
    const order = ["Skip to content", "site-backdrop", 'id="main"', "data-analytics", "data-speed"];
    const positions = order.map((marker) => html.indexOf(marker));
    expect(positions.every((at) => at >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("registers the Serwist worker from /serwist/sw.js, never reloading on reconnect", async () => {
    const html = await page();
    expect(html).toContain('data-sw-url="/serwist/sw.js"');
    expect(html).toContain('data-reload-on-online="false"');
  });

  it("sets the site's address, theme colour and icons for every page", async () => {
    const { metadata, viewport } = await import("./layout");
    expect(metadata.metadataBase).toEqual(new URL("https://mashup.miitdaga.in/"));
    expect(viewport.themeColor).toBe("#131209");
    expect(metadata.icons).toMatchObject({ apple: "/img/apple-touch-icon.png" });
  });
});

describe("service worker route", () => {
  it("builds src/sw/sw.ts with the precache globs and the deploy's id", async () => {
    await import("./serwist/[path]/route");
    const { swSrc, globPatterns, esbuildOptions } = serwistRoute.options;
    expect(swSrc).toBe("src/sw/sw.ts");
    expect(globPatterns).toContain(".next/static/**/*.{js,css,woff2}");
    expect(esbuildOptions?.define?.["BUILD_ID"]).toMatch(/^".+"$/);
  });
});
