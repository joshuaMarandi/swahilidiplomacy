import Link from "next/link";
import { PageIntro } from "@/components/site/page-intro";
import { EmptyState, Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/lib/site";

const lead = "PAMOJA: Journal of Cultural Diplomacy and Global Understanding, a planned open-access student publication with editorial review.";
export const metadata = pageMetadata("Journal", lead, "/journal");

const sections = [
  "Diplomacy and Society",
  "Indigenous Perspectives",
  "Language and Power",
  "Voices Across Borders",
  "Arts and Expression",
  "Culinary Diplomacy",
  "Global Encounters",
  "Emerging Scholars",
  "From the Archive",
];

export default function JournalPage() {
  return (
    <>
      <PageIntro title="Pamoja Journal" lead={lead} />
      <Section id="sections" title="Planned sections">
        <ul className="grid gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map((section) => (
            <li key={section} className="panel px-6 py-5 text-center text-strong">
              {section}
            </li>
          ))}
        </ul>
      </Section>
      <Section id="submissions" title="Submissions">
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link href="/policies/publication-ethics">Read our publication ethics</Link>
            </Button>
          }
        >
          No issue has been published and submissions are not open yet. The first call will be announced here. There will be
          no fee to submit.
        </EmptyState>
      </Section>
    </>
  );
}
