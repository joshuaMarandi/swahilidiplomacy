import { ContributeForm } from "@/components/forms/contribute-form";
import { FormClosed } from "@/components/forms/form-closed";
import { PageIntro } from "@/components/site/page-intro";
import { Section } from "@/components/site/section";
import { hasScanner } from "@/lib/files";
import { pageMetadata } from "@/lib/site";
import { hasServiceKey } from "@/lib/supabase/server";

const lead = "Share a story, a recipe, a song, a photograph or an object that matters to you, on your own terms.";
export const metadata = pageMetadata("Contribute to the archive", lead, "/archive/contribute");

const steps = [
  { title: "You send it", text: "Nothing you send is public. Only the archive team can see it." },
  { title: "We review it with you", text: "We check rights and context, and write to you if anything is unclear." },
  { title: "You decide", text: "It is published only with your agreement, and you can withdraw it later." },
];

export default function ContributePage() {
  return (
    <>
      <PageIntro title="Contribute to the archive" lead={lead} />
      <Section id="how" title="What happens to it">
        <ol className="grid gap-4.5 md:grid-cols-3">
          {steps.map(({ title, text }) => (
            <li key={title} className="panel px-6.5 py-7">
              <h3 className="text-[1.1875rem]">{title}</h3>
              <p className="mt-3 text-base text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </Section>
      <Section id="form" title="Your contribution">
        {hasServiceKey ? <ContributeForm onlyImages={!hasScanner} /> : <FormClosed />}
      </Section>
    </>
  );
}
