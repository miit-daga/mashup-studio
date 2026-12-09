/**
 * Search and sharing data copied exactly from the pages before the move to Next.js: title,
 * description and structured data (JSON-LD). Keep a page's visible questions in step with
 * its FAQPage block.
 */

import type { PageData } from "./page-data";

export const tools: PageData = {
  path: "/tools/",
  title: "Free audio tools: BPM finder, key finder, cutter, joiner · Mashup Studio",
  description:
    "Free audio tools that run in your browser: find a song's BPM or key, cut an MP3 with fades, or join songs with a crossfade. Your files are never uploaded.",
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Mashup Studio tools",
      url: "https://mashup.miitdaga.in/tools/",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (web browser)",
      browserRequirements: "Requires JavaScript and Web Audio",
      description:
        "Free audio tools that run in your browser: find a song's BPM or key, cut an MP3 with fades, or join songs with a crossfade. Your files are never uploaded.",
      image: "https://mashup.miitdaga.in/img/og.png",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      isPartOf: {
        "@type": "WebSite",
        name: "Mashup Studio",
        url: "https://mashup.miitdaga.in/",
      },
      author: {
        "@type": "Person",
        name: "Miit Daga",
        url: "https://miitdaga.in",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "Are the tools free?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. There is no account, no limit on files and no watermark.",
          },
        },
        {
          "@type": "Question",
          name: "Are my files uploaded?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. Every tool reads, analyzes and saves your audio inside your browser on your computer. Nothing is sent to a server.",
          },
        },
        {
          "@type": "Question",
          name: "Do the tools work offline?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes, after your first visit. The tools and the studio are stored by your browser so they open without an internet connection.",
          },
        },
        {
          "@type": "Question",
          name: "Which files work?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Any audio file your browser can play, such as MP3, M4A, WAV, OGG or FLAC. Very long files need more memory.",
          },
        },
      ],
    },
  ],
};

export const bpmFinder: PageData = {
  path: "/tools/bpm-finder/",
  title: "BPM finder: find the tempo of any song online · Mashup Studio",
  description:
    "Free BPM finder. Add audio files to see each song's tempo, key and how steady its beat is. Runs in your browser; your files are never uploaded.",
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "BPM finder",
      url: "https://mashup.miitdaga.in/tools/bpm-finder/",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (web browser)",
      browserRequirements: "Requires JavaScript and Web Audio",
      description:
        "Free BPM finder. Add audio files to see each song's tempo, key and how steady its beat is. Runs in your browser; your files are never uploaded.",
      image: "https://mashup.miitdaga.in/img/og.png",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      isPartOf: {
        "@type": "WebSite",
        name: "Mashup Studio",
        url: "https://mashup.miitdaga.in/",
      },
      author: {
        "@type": "Person",
        name: "Miit Daga",
        url: "https://miitdaga.in",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How accurate is the BPM?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "On songs with a steady beat it is usually within a fraction of a BPM. Songs with a live drummer, tempo changes or no drums are harder, and the beat grid figure shows how sure the reading is.",
          },
        },
        {
          "@type": "Question",
          name: "Why is the BPM half or double what I expected?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Many songs can be counted at two speeds, such as 85 or 170 BPM. The finder picks one. The Half and Double buttons give you the other reading.",
          },
        },
        {
          "@type": "Question",
          name: "Are my files uploaded?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. Each file is decoded and analyzed by your browser on your computer. Nothing is sent to a server. After your first visit, the tools also work without an internet connection.",
          },
        },
        {
          "@type": "Question",
          name: "Which files work?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Any audio file your browser can play, such as MP3, M4A, WAV, OGG or FLAC. Very long files need more memory.",
          },
        },
      ],
    },
  ],
};

export const keyFinder: PageData = {
  path: "/tools/key-finder/",
  title: "Song key finder with Camelot codes · Mashup Studio",
  description:
    "Free song key finder. Add audio files to see each song's key, its Camelot code and the keys it mixes well with. Runs in your browser; your files are never uploaded.",
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Key finder",
      url: "https://mashup.miitdaga.in/tools/key-finder/",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (web browser)",
      browserRequirements: "Requires JavaScript and Web Audio",
      description:
        "Free song key finder. Add audio files to see each song's key, its Camelot code and the keys it mixes well with. Runs in your browser; your files are never uploaded.",
      image: "https://mashup.miitdaga.in/img/og.png",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      isPartOf: {
        "@type": "WebSite",
        name: "Mashup Studio",
        url: "https://mashup.miitdaga.in/",
      },
      author: {
        "@type": "Person",
        name: "Miit Daga",
        url: "https://miitdaga.in",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What is a Camelot code?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "A short name for a key that DJs use, such as 8A for A minor. Keys next to each other on the wheel share most of their notes, so songs in them mix without clashing.",
          },
        },
        {
          "@type": "Question",
          name: "Why does it say minor when the song sounds major?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "A major key and its relative minor use the same notes, such as C major and A minor, and key detection sometimes picks the other one. Both have the same Camelot number, so the mixing advice stays the same.",
          },
        },
        {
          "@type": "Question",
          name: "What does low confidence mean?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The song may change key, use few chords, or be mostly drums or speech. Check the key by ear before you rely on it.",
          },
        },
        {
          "@type": "Question",
          name: "Are my files uploaded?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. Each file is decoded and analyzed by your browser on your computer. Nothing is sent to a server. After your first visit, the tools also work without an internet connection.",
          },
        },
      ],
    },
  ],
};

export const audioCutter: PageData = {
  path: "/tools/audio-cutter/",
  title: "Cut MP3 online: free audio cutter with fades · Mashup Studio",
  description:
    "Free audio cutter. Cut a part out of a song, add a fade in or out, listen, and save it as MP3 or WAV. Runs in your browser; your file is never uploaded.",
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Audio cutter",
      url: "https://mashup.miitdaga.in/tools/audio-cutter/",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (web browser)",
      browserRequirements: "Requires JavaScript and Web Audio",
      description:
        "Free audio cutter. Cut a part out of a song, add a fade in or out, listen, and save it as MP3 or WAV. Runs in your browser; your file is never uploaded.",
      image: "https://mashup.miitdaga.in/img/og.png",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      isPartOf: {
        "@type": "WebSite",
        name: "Mashup Studio",
        url: "https://mashup.miitdaga.in/",
      },
      author: {
        "@type": "Person",
        name: "Miit Daga",
        url: "https://miitdaga.in",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "Will the cut sound worse than the original?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The WAV keeps every sample of the part you chose. The MP3 is encoded at 320 kbps, the highest MP3 setting, so the difference is very hard to hear.",
          },
        },
        {
          "@type": "Question",
          name: "Can I make a ringtone?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Pick a short part, add a fade out of a second or two and save it as MP3. Android phones accept MP3 ringtones. iPhones need the M4R format, which this tool does not make.",
          },
        },
        {
          "@type": "Question",
          name: "Is the file uploaded?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. The song is decoded, cut and encoded by your browser on your computer. After your first visit, the tools also work without an internet connection.",
          },
        },
        {
          "@type": "Question",
          name: "Which files can I cut?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Any audio file your browser can play, such as MP3, M4A, WAV, OGG or FLAC. Very long files need more memory.",
          },
        },
      ],
    },
  ],
};

export const joinSongs: PageData = {
  path: "/tools/join-songs/",
  title: "Join songs online with a crossfade · Mashup Studio",
  description:
    "Free tool to join songs into one file. Put whole songs in order with a crossfade between each, match their loudness and save as MP3 or WAV. Runs in your browser.",
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Join songs",
      url: "https://mashup.miitdaga.in/tools/join-songs/",
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (web browser)",
      browserRequirements: "Requires JavaScript and Web Audio",
      description:
        "Free tool to join songs into one file. Put whole songs in order with a crossfade between each, match their loudness and save as MP3 or WAV. Runs in your browser.",
      image: "https://mashup.miitdaga.in/img/og.png",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
      isPartOf: {
        "@type": "WebSite",
        name: "Mashup Studio",
        url: "https://mashup.miitdaga.in/",
      },
      author: {
        "@type": "Person",
        name: "Miit Daga",
        url: "https://miitdaga.in",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How long should the crossfade be?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "4 to 8 seconds suits most songs. Use 0 to put the songs back to back with no overlap.",
          },
        },
        {
          "@type": "Question",
          name: "Can I join only part of each song?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Not here: this tool joins whole files. The studio lets you pick the part of each song you want and moves each cut to the nearest bar line.",
          },
        },
        {
          "@type": "Question",
          name: "What does Match loudness do?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "It measures how loud each song sounds, then turns quiet songs up and loud songs down so the joined file plays at an even volume.",
          },
        },
        {
          "@type": "Question",
          name: "Are my files uploaded?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. The songs are decoded, joined and encoded by your browser on your computer. Nothing is sent to a server. After your first visit, the tools also work without an internet connection.",
          },
        },
      ],
    },
  ],
};
