import { CardGrid } from "@/components/site/card-grid";
import { PageIntro } from "@/components/site/page-intro";
import { EmptyState } from "@/components/site/section";
import { getPages } from "@/lib/content";
import { pageMetadata } from "@/lib/site";

const lead = "How we look after your information, your work and the knowledge people share with us.";
export const metadata = pageMetadata("Policies", lead, "/policies");

export default async function PoliciesPage() {
  const policies = (await getPages()).filter((page) => page.kind === "policy");
  return (
    <>
      <PageIntro title="Policies" lead={lead} />
      <div className="site-width pb-10 md:pb-14">
        {policies.length > 0 ? (
          <CardGrid
            headingLevel="h2"
            cards={policies.map(({ slug, title, summary }) => ({ href: `/policies/${slug}`, title, text: summary }))}
          />
        ) : (
          <EmptyState>Our policies are being written and will appear here.</EmptyState>
        )}
      </div>
    </>
  );
}
