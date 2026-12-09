/** Escapes `<` so a value can never close the script element early. */
export function serializeJsonLd(block: object): string {
  return JSON.stringify(block).replaceAll("<", "\\u003c");
}

/** The page's structured data blocks (WebApplication, FAQPage), as search engines read them. */
export function JsonLd({ blocks }: { readonly blocks: readonly object[] }) {
  return blocks.map((block) => {
    const json = serializeJsonLd(block);
    return (
      <script key={json} type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
    );
  });
}
