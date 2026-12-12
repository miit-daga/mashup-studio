/**
 * Search and sharing data copied exactly from the pages before the move to Next.js: title,
 * description and structured data (JSON-LD). Keep a page's visible questions in step with
 * its FAQPage block.
 */

import type { PageData } from "./page-data";

export const home: PageData = {
  path: "/",
  title: "Mashup Studio · Free online song medley maker, cut on the bar",
  description:
    "Free online song medley maker. Add audio files or YouTube links, pick the parts, and get crossfades cut on the bar and an MP3. Runs in your browser.",
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Mashup Studio",
      url: "https://mashup.miitdaga.in/",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (web browser)",
      browserRequirements: "Requires JavaScript and Web Audio",
      description:
        "Free online song medley maker. Add audio files or YouTube links, pick the parts, and get crossfades cut on the bar and an MP3. Runs in your browser.",
      image: "https://mashup.miitdaga.in/img/og-card.jpg",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      author: {
        "@type": "Person",
        name: "Miit Daga",
        url: "https://miitdaga.in",
        jobTitle: "Software Development Engineer",
        sameAs: ["https://github.com/miit-daga", "https://www.linkedin.com/in/miit-daga/"],
      },
      copyrightHolder: {
        "@type": "Person",
        name: "Miit Daga",
      },
      copyrightYear: 2026,
      license: "https://github.com/miit-daga/mashup-studio/blob/main/LICENSE",
      codeRepository: "https://github.com/miit-daga/mashup-studio",
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What can I add?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Any audio file your browser can play, such as MP3, M4A, WAV, OGG or FLAC. With the free helper running, you can also paste YouTube links (youtube.com/watch, youtu.be or youtube.com/shorts).",
          },
        },
        {
          "@type": "Question",
          name: "Do I need to install anything?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Not for audio files: the studio runs in your browser. YouTube links need the helper, a small free program that downloads songs on your own computer. Set it up with one command.",
          },
        },
        {
          "@type": "Question",
          name: "Will my songs be sped up?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Not unless you turn on Match tempos. Then songs within the limit you choose, 8% by default, are stretched to one shared tempo without changing their pitch.",
          },
        },
        {
          "@type": "Question",
          name: "Why did my cut move a little?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Cuts move to the nearest bar line so the music never stops halfway through a beat. Set Snap cuts to Exact times to keep your numbers. If a cut lands in the wrong place in the bar, change Bar starts on for that song.",
          },
        },
        {
          "@type": "Question",
          name: "Does it work with any song?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "It works best with songs that keep a steady beat. When a song’s tempo drifts, the studio says its beat grid is unsure so you can set those cuts yourself.",
          },
        },
        {
          "@type": "Question",
          name: "What do I get at the end?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "A 320 kbps MP3 and a 24 bit WAV, ready to download. Your songs and settings stay in this browser, so you can come back and change the mix later.",
          },
        },
        {
          "@type": "Question",
          name: "Can I install it and use it offline?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. In Chrome or Edge, use the install button in the address bar or the browser menu. On an iPhone or iPad, tap Share, then Add to Home Screen. After your first visit, the studio and the free tools open without an internet connection. YouTube links still need a connection and the helper.",
          },
        },
        {
          "@type": "Question",
          name: "Can I post the medley online?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The songs still belong to their rights holders. Check the song licenses and the rules of the platform before you publish a medley.",
          },
        },
      ],
    },
  ],
};

export const studio: PageData = {
  path: "/studio/",
  title: "Studio · Mashup Studio, the free song medley maker",
  description:
    "Drop in your songs or paste YouTube links, set the start and end of each part, preview every crossfade and export your medley as MP3 or WAV. Runs in your browser.",
  jsonLd: [],
};
