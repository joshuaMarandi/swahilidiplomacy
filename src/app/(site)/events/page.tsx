import Link from "next/link";
import { EventList } from "@/components/site/event-list";
import { PageIntro } from "@/components/site/page-intro";
import { EmptyState, Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { getEvents } from "@/lib/content";
import { splitEvents } from "@/lib/events";
import { pageMetadata } from "@/lib/site";

const lead = "Gatherings, conversations and celebrations, open to people of every language background.";
export const metadata = pageMetadata("Events", lead, "/events");

export default async function EventsPage() {
  const { upcoming, past } = splitEvents(await getEvents());
  return (
    <>
      <PageIntro title="Events" lead={lead} />
      <Section id="upcoming" title="Upcoming">
        {upcoming.length > 0 ? (
          <EventList events={upcoming} />
        ) : (
          <EmptyState
            action={
              <Button asChild variant="outline">
                <Link href="/get-involved">Share an idea</Link>
              </Button>
            }
          >
            No events are scheduled yet. New dates will appear here as soon as they are confirmed.
          </EmptyState>
        )}
      </Section>
      {past.length > 0 && (
        <Section id="past" title="Past events">
          <EventList events={past} />
        </Section>
      )}
    </>
  );
}
