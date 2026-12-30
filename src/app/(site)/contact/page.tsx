import Link from "next/link";
import { ContactForm } from "@/components/forms/public-forms";
import { PageIntro } from "@/components/site/page-intro";
import { EmptyState, Section } from "@/components/site/section";
import { getSettings } from "@/lib/content";
import { pageMetadata } from "@/lib/site";
import { hasServiceKey } from "@/lib/supabase/server";

const lead = "Questions, ideas, corrections and partnership proposals are all welcome.";
export const metadata = pageMetadata("Contact", lead, "/contact");

export default async function ContactPage() {
  const { contact_email: email } = await getSettings();
  return (
    <>
      <PageIntro title="Contact" lead={lead} />
      {hasServiceKey && (
        <Section id="write" title="Write to us">
          <ContactForm />
        </Section>
      )}
      <div className="site-width space-y-10 py-10 text-center md:py-14">
        {email ? (
          <p className="panel panel-feature mx-auto max-w-2xl">
            Email the student team at{" "}
            <a href={`mailto:${email}`} className="break-words font-semibold underline underline-offset-4">
              {email}
            </a>
          </p>
        ) : !hasServiceKey && (
          <EmptyState>Our contact address is being set up and will appear here soon.</EmptyState>
        )}
        <p className="mx-auto max-w-xl text-base text-muted-foreground">
          To ask for something to be changed or removed,{" "}
          <Link href="/takedown" className="underline underline-offset-4">
            send us a request
          </Link>
          . To report a mistake, see{" "}
          <Link href="/policies/corrections" className="underline underline-offset-4">
            corrections
          </Link>
          . Please do not send identity documents or other sensitive details.
        </p>
      </div>
    </>
  );
}
