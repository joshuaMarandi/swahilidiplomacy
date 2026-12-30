import Link from "next/link";
import { PageIntro } from "@/components/site/page-intro";
import { EmptyState, Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { PartnerCard, PersonCard } from "@/components/views/community-cards";
import { getPartners, getPeople } from "@/lib/content";
import { pageMetadata } from "@/lib/site";

const lead = "The students who run the club and the partners who work with us.";
export const metadata = pageMetadata("Community", lead, "/community");

export default async function CommunityPage() {
  const [people, partners] = await Promise.all([getPeople(), getPartners()]);
  return (
    <>
      <PageIntro title="Community" lead={lead} />
      <Section id="team" title="Student team">
        {people.length > 0 ? (
          <ul className="grid gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((person) => (
              <li key={person.slug} className="panel space-y-3 px-6.5 py-7">
                <PersonCard person={person} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            action={
              <Button asChild variant="outline">
                <Link href="/get-involved">See how to help</Link>
              </Button>
            }
          >
            The student team is still forming. There is room for organisers, editors, artists and hosts.
          </EmptyState>
        )}
      </Section>
      <Section id="partners" title="Partners">
        {partners.length > 0 ? (
          <ul className="grid gap-4.5 sm:grid-cols-2">
            {partners.map((partner) => (
              <li key={partner.slug} className="panel space-y-3 px-6.5 py-7">
                <PartnerCard partner={partner} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            action={
              <Button asChild variant="outline">
                <Link href="/contact">Contact us</Link>
              </Button>
            }
          >
            We name partners only after they have agreed. If your group would like to work with us, please get in touch.
          </EmptyState>
        )}
      </Section>
    </>
  );
}
