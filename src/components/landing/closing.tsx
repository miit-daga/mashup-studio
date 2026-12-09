import { ButtonLink } from "@/components/glass/button-link";
import { Surface } from "@/components/glass/surface";
import { CONTAINER } from "./container";
import { Reveal } from "./reveal";

const MAKER_LINKS = [
  { href: "https://miitdaga.in", label: "Portfolio" },
  { href: "https://github.com/miit-daga", label: "GitHub" },
  { href: "https://www.linkedin.com/in/miit-daga/", label: "LinkedIn" },
];

/** The last call to open the studio, and who makes it. */
export function Closing() {
  return (
    <section
      aria-labelledby="close-title"
      className={`${CONTAINER} flex flex-col gap-12 pt-24 pb-24 max-sm:gap-8 max-sm:pt-16`}
    >
      <Reveal>
        <Surface className="flex flex-col items-start gap-6 p-12 max-sm:p-6">
          <h2 id="close-title" className="text-heading-2">
            Make your first medley
          </h2>
          <p className="max-w-[48ch] text-lead text-muted">
            Nothing to sign up for. The studio works in your browser and your songs stay on your
            computer.
          </p>
          <ButtonLink href="/studio/" variant="primary">
            Open the studio
          </ButtonLink>
        </Surface>
      </Reveal>
      <Reveal>
        <aside aria-labelledby="maker-title">
          <Surface className="flex flex-col gap-3 p-8 max-sm:p-5">
            <h2 id="maker-title" className="text-title-3">
              Made by Miit Daga
            </h2>
            <p className="max-w-[60ch] text-body-3 text-muted">
              Mashup Studio is built and looked after by Miit Daga, a software development engineer
              who works on backend and full-stack systems.
            </p>
            <ul className="-ms-2 flex flex-wrap gap-x-4">
              {MAKER_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    rel="me"
                    className="prose-link inline-flex min-h-11 items-center px-2 text-body-3"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </Surface>
        </aside>
      </Reveal>
    </section>
  );
}
