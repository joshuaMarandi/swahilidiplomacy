import { FormClosed } from "@/components/forms/form-closed";
import { TakedownForm } from "@/components/forms/public-forms";
import { PageIntro } from "@/components/site/page-intro";
import { Section } from "@/components/site/section";
import { pageMetadata } from "@/lib/site";
import { hasServiceKey } from "@/lib/supabase/server";

const lead = "If something on this website is about you, belongs to you or was shared without permission, tell us and we will look into it.";
export const metadata = pageMetadata("Ask us to change or remove something", lead, "/takedown");

export default async function TakedownPage({ searchParams }: PageProps<"/takedown">) {
  const { item } = await searchParams;
  return (
    <>
      <PageIntro title="Ask us to change or remove something" lead={lead} />
      <Section id="request" title="Your request">
        {hasServiceKey ? <TakedownForm item={typeof item === "string" ? item.slice(0, 500) : ""} /> : <FormClosed />}
      </Section>
    </>
  );
}
