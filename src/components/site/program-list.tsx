import { CardGrid } from "@/components/site/card-grid";
import type { Program } from "@/lib/content";

export function ProgramList({ programs, headingLevel }: { programs: Program[]; headingLevel: "h2" | "h3" }) {
  return (
    <CardGrid
      headingLevel={headingLevel}
      cards={programs.map(({ slug, title, swahili_title, summary }) => ({
        href: `/programs/${slug}`,
        title,
        swahili: swahili_title,
        text: summary,
      }))}
    />
  );
}
