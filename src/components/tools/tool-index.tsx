import Link from "next/link";
import { Surface } from "@/components/glass/surface";
import type { Question } from "@/components/landing/faq-list";

const TOOLS = [
  {
    href: "/tools/bpm-finder/",
    name: "BPM finder",
    note: "Find the tempo of one or more songs, with a note when the beat is unsure.",
  },
  {
    href: "/tools/key-finder/",
    name: "Key finder",
    note: "Find a song's key and Camelot code, and the keys it mixes well with.",
  },
  {
    href: "/tools/audio-cutter/",
    name: "Audio cutter",
    note: "Cut a part out of a song, add a fade in or out, and save it as MP3 or WAV.",
  },
  {
    href: "/tools/join-songs/",
    name: "Join songs",
    note: "Put whole songs one after another with a crossfade, and save one file.",
  },
];

export const TOOLS_QUESTIONS: readonly Question[] = [
  {
    question: "Are the tools free?",
    answer: "Yes. There is no account, no limit on files and no watermark.",
  },
  {
    question: "Are my files uploaded?",
    answer:
      "No. Every tool reads, analyzes and saves your audio inside your browser on your computer. Nothing is sent to a server.",
  },
  {
    question: "Do the tools work offline?",
    answer:
      "Yes, after your first visit. The tools and the studio are stored by your browser so they open without an internet connection.",
  },
  {
    question: "Which files work?",
    answer:
      "Any audio file your browser can play, such as MP3, M4A, WAV, OGG or FLAC. Very long files need more memory.",
  },
];

/** The four tools as glass cards; the whole card is the link. */
export function ToolLinks() {
  return (
    <ul className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
      {TOOLS.map((tool) => (
        <li key={tool.href}>
          <Surface className="h-full">
            <Link
              href={tool.href}
              className="flex h-full flex-col gap-1 rounded-card p-5 no-underline"
            >
              <span className="text-title-2">{tool.name}</span>
              <span className="text-body-6 text-muted">{tool.note}</span>
            </Link>
          </Surface>
        </li>
      ))}
    </ul>
  );
}
