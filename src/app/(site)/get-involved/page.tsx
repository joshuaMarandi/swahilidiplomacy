import { FormClosed } from "@/components/forms/form-closed";
import { JoinForm } from "@/components/forms/public-forms";
import { CardGrid } from "@/components/site/card-grid";
import { PageIntro } from "@/components/site/page-intro";
import { Section } from "@/components/site/section";
import { pageMetadata } from "@/lib/site";
import { hasServiceKey } from "@/lib/supabase/server";

const lead = "Come as you are. You do not need to speak Swahili or have any experience of diplomacy.";
export const metadata = pageMetadata("Get involved", lead, "/get-involved");

const ways = [
  { title: "Take part", text: "Come to a gathering, listen, ask questions and meet people." },
  { title: "Host or facilitate", text: "Help run a program, welcome guests or guide a conversation." },
  { title: "Share a story", text: "Tell a story, bring an object or share a skill, on your own terms." },
  { title: "Write, edit or design", text: "Help build the archive and the student journal." },
  { title: "Partner with us", text: "Bring your student group, class or community organisation into a program." },
];

export default function GetInvolvedPage() {
  return (
    <>
      <PageIntro title="Get involved" lead={lead} />
      <Section id="ways" title="Ways to take part">
        <CardGrid cards={ways} headingLevel="h3" />
      </Section>
      <Section id="join" title="Join us" intro="Tell us a little about yourself. We will write back.">
        {hasServiceKey ? <JoinForm /> : <FormClosed />}
      </Section>
    </>
  );
}
