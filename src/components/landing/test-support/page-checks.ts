import * as z from "zod/mini";

const NBSP = String.fromCharCode(160);

const faqPage = z.object({
  "@type": z.literal("FAQPage"),
  mainEntity: z.array(
    z.object({ name: z.string(), acceptedAnswer: z.object({ text: z.string() }) }),
  ),
});

/** The questions and answers of a page's FAQPage block. */
export function faqFromJsonLd(blocks: readonly object[]): [string, string][] {
  const block = blocks.find((item) => faqPage.safeParse(item).success);
  return faqPage.parse(block).mainEntity.map((item) => [item.name, item.acceptedAnswer.text]);
}

/** The questions and answers the page shows, read from its <details> tiles. */
export function faqOnPage(root: ParentNode): [string, string][] {
  return [...root.querySelectorAll("details")].map((tile) => [
    tile.querySelector("summary")?.textContent ?? "",
    (tile.querySelector("summary + div")?.textContent ?? "").replaceAll(NBSP, " "),
  ]);
}

/** Stand-ins for the browser features the reveal and figure animations watch. */
export class StillObserver {
  observe(): void {
    return undefined;
  }
  unobserve(): void {
    return undefined;
  }
  disconnect(): void {
    return undefined;
  }
}
