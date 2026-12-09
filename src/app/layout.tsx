import "./globals.css";
import { SerwistProvider } from "@serwist/turbopack/react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Backdrop } from "@/components/site/backdrop";
import { SkipLink } from "@/components/site/skip-link";
import { SITE_NAME, SITE_URL } from "@/content/page-data";
import { SW_URL } from "@/sw/routes";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: SITE_NAME,
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: "/img/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#131209",
  colorScheme: "dark",
};

/**
 * Every page: fonts, the warm backdrop the glass bends, the skip link, analytics and the
 * offline cache. The service worker registers after the page has loaded and never in
 * development, where it would serve stale code.
 */
export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <SkipLink />
        <Backdrop />
        <SerwistProvider
          swUrl={SW_URL}
          disable={process.env.NODE_ENV === "development"}
          reloadOnOnline={false}
        >
          {children}
        </SerwistProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
