import type { MetadataRoute } from "next";

const ICON_192 = { src: "/img/icon-192.png", sizes: "192x192", type: "image/png" };

/** Installable app: opens on the studio, with shortcuts to the studio and the tools. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/studio/",
    name: "Mashup Studio",
    short_name: "Mashup",
    description: "Free online song medley maker: cut on the bar, crossfaded, exported as MP3.",
    start_url: "/studio/",
    scope: "/",
    display: "standalone",
    background_color: "#131209",
    theme_color: "#131209",
    icons: [
      ICON_192,
      { src: "/img/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      {
        name: "Open the studio",
        short_name: "Studio",
        description: "Make a medley from your songs",
        url: "/studio/",
        icons: [ICON_192],
      },
      {
        name: "Free audio tools",
        short_name: "Tools",
        description: "BPM finder, key finder, audio cutter and join songs",
        url: "/tools/",
        icons: [ICON_192],
      },
    ],
  };
}
