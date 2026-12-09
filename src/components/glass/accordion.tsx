import type { ReactNode } from "react";
import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionTrigger,
} from "@/components/liquid-glass/glass-accordion";
import { WARM_GLASS } from "./look";

export interface AccordionItem {
  /** Stable id, unique in the list. */
  readonly value: string;
  readonly title: string;
  readonly content: ReactNode;
}

export interface AccordionProps {
  readonly items: readonly AccordionItem[];
  /** Let several items stay open at once. */
  readonly multiple?: boolean;
  readonly className?: string;
}

/**
 * A block of glass tiles that part to open one answer. Closed answers stay in the page,
 * hidden until found, so find-in-page and search engines still read them; keep them in step
 * with the page's FAQPage data.
 */
export function Accordion({ items, multiple = false, className = "" }: AccordionProps) {
  return (
    <GlassAccordion
      variant="tiles"
      multiple={multiple}
      optics={WARM_GLASS}
      hiddenUntilFound
      className={className}
    >
      {items.map((item) => (
        <GlassAccordionItem key={item.value} value={item.value}>
          <GlassAccordionTrigger className="text-title-3">{item.title}</GlassAccordionTrigger>
          <GlassAccordionContent className="text-body-3 text-muted">
            {item.content}
          </GlassAccordionContent>
        </GlassAccordionItem>
      ))}
    </GlassAccordion>
  );
}
