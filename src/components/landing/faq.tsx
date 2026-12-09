import Link from "next/link";
import { SECTION } from "./container";
import { FaqList, type Question } from "./faq-list";
import { Reveal } from "./reveal";

const NBSP = String.fromCharCode(160);

/** The landing page's questions, word for word as in its FAQPage data. */
export const HOME_QUESTIONS: readonly Question[] = [
  {
    question: "What can I add?",
    answer:
      "Any audio file your browser can play, such as MP3, M4A, WAV, OGG or FLAC. With the free helper running, you can also paste YouTube links (youtube.com/watch, youtu.be or youtube.com/shorts).",
  },
  {
    question: "Do I need to install anything?",
    answer: (
      <>
        Not for audio files: the studio runs in your browser. YouTube links need the helper, a small
        free program that downloads songs on your own computer.{" "}
        <Link href="/helper/" className="prose-link">
          Set it up with one command
        </Link>
        .
      </>
    ),
  },
  {
    question: "Will my songs be sped up?",
    answer:
      "Not unless you turn on Match tempos. Then songs within the limit you choose, 8% by default, are stretched to one shared tempo without changing their pitch.",
  },
  {
    question: "Why did my cut move a little?",
    answer:
      "Cuts move to the nearest bar line so the music never stops halfway through a beat. Set Snap cuts to Exact times to keep your numbers. If a cut lands in the wrong place in the bar, change Bar starts on for that song.",
  },
  {
    question: "Does it work with any song?",
    answer:
      "It works best with songs that keep a steady beat. When a song’s tempo drifts, the studio says its beat grid is unsure so you can set those cuts yourself.",
  },
  {
    question: "What do I get at the end?",
    answer: `A 320${NBSP}kbps MP3 and a 24 bit WAV, ready to download. Your songs and settings stay in this browser, so you can come back and change the mix later.`,
  },
  {
    question: "Can I install it and use it offline?",
    answer: (
      <>
        Yes. In Chrome or Edge, use the install button in the address bar or the browser menu. On an
        iPhone or iPad, tap Share, then Add to Home Screen. After your first visit, the studio and
        the{" "}
        <Link href="/tools/" className="prose-link">
          free tools
        </Link>{" "}
        open without an internet connection. YouTube links still need a connection and the helper.
      </>
    ),
  },
  {
    question: "Can I post the medley online?",
    answer:
      "The songs still belong to their rights holders. Check the song licenses and the rules of the platform before you publish a medley.",
  },
];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className={SECTION}>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-start gap-12 max-md:grid-cols-1 max-md:gap-8">
        <Reveal>
          <h2 id="faq-title" className="text-heading-2">
            Questions
          </h2>
        </Reveal>
        <Reveal>
          <FaqList questions={HOME_QUESTIONS} />
        </Reveal>
      </div>
    </section>
  );
}
