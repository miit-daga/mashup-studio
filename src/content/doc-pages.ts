/**
 * Search and sharing data copied exactly from the pages before the move to Next.js: title,
 * description and structured data (JSON-LD). Keep a page's visible questions in step with
 * its FAQPage block.
 */

import type { PageData } from "./page-data";

export const helper: PageData = {
  path: "/helper/",
  title: "Use YouTube links · Mashup Studio",
  description:
    "Install the free Mashup Studio helper to use YouTube links in your medleys. One command on macOS and Linux; the helper only runs on your own computer.",
  jsonLd: [],
};

export const privacy: PageData = {
  path: "/privacy/",
  title: "Privacy · Mashup Studio",
  description:
    "Mashup Studio has no accounts and no cookies. Your songs are mixed in your browser and never uploaded.",
  jsonLd: [],
};

export const terms: PageData = {
  path: "/terms/",
  title: "Terms · Mashup Studio",
  description: "Terms for using Mashup Studio, a free and open source song medley maker.",
  jsonLd: [],
};
