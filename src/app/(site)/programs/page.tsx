import { PageIntro } from "@/components/site/page-intro";
import { ProgramList } from "@/components/site/program-list";
import { EmptyState } from "@/components/site/section";
import { getPrograms } from "@/lib/content";
import { pageMetadata } from "@/lib/site";

const lead = "Proposed programs for meeting, listening and learning across cultures. No Swahili is needed for any of them.";
export const metadata = pageMetadata("Programs", lead, "/programs");

export default async function ProgramsPage() {
  const programs = await getPrograms();
  return (
    <>
      <PageIntro title="Programs" lead={lead} />
      <div className="site-width pb-10 md:pb-14">
        {programs.length > 0 ? (
          <ProgramList programs={programs} headingLevel="h2" />
        ) : (
          <EmptyState>Our programs are being prepared. Please check back soon.</EmptyState>
        )}
      </div>
    </>
  );
}
