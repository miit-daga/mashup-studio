import Link from "next/link";
import type { Question } from "@/components/landing/faq-list";

/** The words of each tool page, as they were before the move. Questions match each FAQPage block. */
export interface ToolCopy {
  readonly title: string;
  readonly lead: string;
  readonly how: readonly string[];
  readonly questions: readonly Question[];
  readonly closing: { readonly title: string; readonly body: string };
}

const UPLOADED =
  "No. Each file is decoded and analyzed by your browser on your computer. Nothing is sent to a server. After your first visit, the tools also work without an internet connection.";
const ANY_FILE =
  "Any audio file your browser can play, such as MP3, M4A, WAV, OGG or FLAC. Very long files need more memory.";

export const BPM_COPY: ToolCopy = {
  title: "BPM finder",
  lead: "Find the tempo of a song. Add one or more audio files to see the BPM, the key and how steady the beat is. Files are read in your browser and never uploaded.",
  how: [
    "The finder decodes each file in your browser and looks for drum hits and other sharp attacks in the music. It fits an even grid of beats to them and reports the tempo of that grid.",
    "Beat grid shows how many of the grid's beats line up with a clear hit. Below half, the tempo is marked as unsure. Many songs can be counted at two speeds, such as 70 or 140 BPM; use Half or Double to switch the reading.",
  ],
  questions: [
    {
      question: "How accurate is the BPM?",
      answer:
        "On songs with a steady beat it is usually within a fraction of a BPM. Songs with a live drummer, tempo changes or no drums are harder, and the beat grid figure shows how sure the reading is.",
    },
    {
      question: "Why is the BPM half or double what I expected?",
      answer:
        "Many songs can be counted at two speeds, such as 85 or 170 BPM. The finder picks one. The Half and Double buttons give you the other reading.",
    },
    { question: "Are my files uploaded?", answer: UPLOADED },
    { question: "Which files work?", answer: ANY_FILE },
  ],
  closing: {
    title: "Make a medley",
    body: "The studio uses the same beat grid to move each cut to the nearest bar line and crossfade one song into the next.",
  },
};

export const KEY_COPY: ToolCopy = {
  title: "Key finder",
  lead: "Find the key of a song. Add one or more audio files to see the key, its Camelot code and the keys that mix well with it. Files are read in your browser and never uploaded.",
  how: [
    "The finder sets the drums aside and measures how much of each of the 12 notes the song uses. It compares that profile with all 24 major and minor keys and picks the closest. Confidence shows how clearly that key beats the next best match.",
    "The Camelot code places the key on a wheel numbered 1 to 12, with A for minor and B for major. Songs mix smoothly with the same code, one number up or down, or the same number with the other letter.",
  ],
  questions: [
    {
      question: "What is a Camelot code?",
      answer:
        "A short name for a key that DJs use, such as 8A for A minor. Keys next to each other on the wheel share most of their notes, so songs in them mix without clashing.",
    },
    {
      question: "Why does it say minor when the song sounds major?",
      answer:
        "A major key and its relative minor use the same notes, such as C major and A minor, and key detection sometimes picks the other one. Both have the same Camelot number, so the mixing advice stays the same.",
    },
    {
      question: "What does low confidence mean?",
      answer:
        "The song may change key, use few chords, or be mostly drums or speech. Check the key by ear before you rely on it.",
    },
    { question: "Are my files uploaded?", answer: UPLOADED },
  ],
  closing: {
    title: "Make a medley",
    body: "The studio shows the key of each song in your medley and can shift a song up or down by up to 6 semitones so songs next to each other fit.",
  },
};

export const CUT_COPY: ToolCopy = {
  title: "Audio cutter",
  lead: "Cut a part out of a song. Set the start and end, add a fade if you want one, listen to the result and save it as MP3 or WAV. The file stays on your computer.",
  how: [
    "Drag the white handles on the waveform, or type the start and end in minutes and seconds, such as 1:05 or 1:05.5. Tap the waveform to listen from that point, and use Play the cut to hear the result with its fades.",
    "The cut keeps the song's own volume; only the fades change it. The MP3 is saved at 320 kbps and the WAV at 24 bit.",
  ],
  questions: [
    {
      question: "Will the cut sound worse than the original?",
      answer:
        "The WAV keeps every sample of the part you chose. The MP3 is encoded at 320 kbps, the highest MP3 setting, so the difference is very hard to hear.",
    },
    {
      question: "Can I make a ringtone?",
      answer:
        "Yes. Pick a short part, add a fade out of a second or two and save it as MP3. Android phones accept MP3 ringtones. iPhones need the M4R format, which this tool does not make.",
    },
    {
      question: "Is the file uploaded?",
      answer:
        "No. The song is decoded, cut and encoded by your browser on your computer. After your first visit, the tools also work without an internet connection.",
    },
    { question: "Which files can I cut?", answer: ANY_FILE },
  ],
  closing: {
    title: "Several songs in one track",
    body: "The studio cuts a part of each song on the bar and crossfades them into one medley.",
  },
};

export const JOIN_COPY: ToolCopy = {
  title: "Join songs",
  lead: "Put whole songs one after another in one file, with a crossfade between each pair. Add the files, set the order and save an MP3 or WAV. Nothing is uploaded.",
  how: [
    "Songs play in the order of the list, each one complete. Where two songs meet, the first fades out while the next fades in over the crossfade length. The fades follow equal-power curves, so the volume does not dip in the middle. A crossfade is never longer than half of the shorter song.",
    "Match loudness measures each song (ITU-R BS.1770) and turns it up or down, by up to 12 dB, to the middle loudness of the set. Peaks are kept below -1 dBFS so the file does not clip. The MP3 is saved at 320 kbps and the WAV at 24 bit.",
  ],
  questions: [
    {
      question: "How long should the crossfade be?",
      answer:
        "4 to 8 seconds suits most songs. Use 0 to put the songs back to back with no overlap.",
    },
    {
      question: "Can I join only part of each song?",
      answer: (
        <>
          Not here: this tool joins whole files.{" "}
          <Link href="/studio/" className="prose-link">
            The studio
          </Link>{" "}
          lets you pick the part of each song you want and moves each cut to the nearest bar line.
        </>
      ),
    },
    {
      question: "What does Match loudness do?",
      answer:
        "It measures how loud each song sounds, then turns quiet songs up and loud songs down so the joined file plays at an even volume.",
    },
    {
      question: "Are my files uploaded?",
      answer:
        "No. The songs are decoded, joined and encoded by your browser on your computer. Nothing is sent to a server. After your first visit, the tools also work without an internet connection.",
    },
  ],
  closing: {
    title: "Pick parts, cut on the bar",
    body: "The studio joins only the parts you choose, moves each cut to the nearest bar line and lets you preview every change of song.",
  },
};
