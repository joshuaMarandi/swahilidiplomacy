import Link from "next/link";
import { ArrowRight } from "lucide-react";

type Card = { title: string; text: string; href?: string; swahili?: string | null };

type Props = { cards: Card[]; headingLevel: "h2" | "h3" };

/** Numbered panel cards. A card with an address is one large link. */
export function CardGrid({ cards, headingLevel: Heading }: Props) {
  return (
    <ul className="grid gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(({ title, text, href, swahili }, i) => (
        <li key={title} className={`panel flex flex-col px-6.5 py-7 ${href ? "panel-link" : ""}`}>
          <span aria-hidden="true" className="text-xs text-label">
            {String(i + 1).padStart(2, "0")}
          </span>
          <Heading className="mt-3 text-[1.1875rem] leading-snug">
            {href ? (
              <Link href={href} className="after:absolute after:inset-0 after:rounded-lg">
                {title}
              </Link>
            ) : (
              title
            )}
          </Heading>
          {swahili && (
            <p lang="sw" className="mt-1 text-sm text-label">
              {swahili}
            </p>
          )}
          <p className="mb-4 mt-2 text-base text-muted-foreground">{text}</p>
          {href && <ArrowRight aria-hidden="true" className="card-arrow mt-auto size-5 self-end text-label" />}
        </li>
      ))}
    </ul>
  );
}
