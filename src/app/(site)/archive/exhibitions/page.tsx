import { CardGrid } from "@/components/site/card-grid";
import { PageIntro } from "@/components/site/page-intro";
import { EmptyState, Section } from "@/components/site/section";
import { ContributeButton } from "@/components/views/archive-views";
import { getExhibitions } from "@/lib/archive";
import { pageMetadata } from "@/lib/site";

const lead = "Records from the archive, brought together around a theme.";
export const metadata = pageMetadata("Exhibitions", lead, "/archive/exhibitions");

export default async function ExhibitionsPage() {
  const exhibitions = await getExhibitions();
  return (
    <>
      <PageIntro title="Exhibitions" lead={lead} />
      <Section id="exhibitions" title={exhibitions.length > 0 ? "All exhibitions" : "The first exhibition is still ahead"}>
        {exhibitions.length > 0 ? (
          <CardGrid headingLevel="h3" cards={exhibitions.map(({ slug, title, summary }) => ({ href: `/archive/exhibitions/${slug}`, title, text: summary }))} />
        ) : (
          <EmptyState action={<ContributeButton />}>Exhibitions grow out of what people share. Would you like to add something?</EmptyState>
        )}
      </Section>
    </>
  );
}
