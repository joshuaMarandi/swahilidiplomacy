import Link from "next/link";
import { ContentImage } from "@/components/site/content-image";
import { EventState } from "@/components/site/event-list";
import { PageIntro } from "@/components/site/page-intro";
import { Prose } from "@/components/site/prose";
import { Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import type { ClubEvent } from "@/lib/content";
import { formatEventTime, splitEvents } from "@/lib/events";

export function EventView({ event }: { event: ClubEvent }) {
  const open = event.state === "scheduled" && splitEvents([event]).upcoming.length > 0;

  return (
    <article>
      <PageIntro title={event.title}>
        <p className="mt-5 text-lg text-muted-foreground">{formatEventTime(event)}</p>
        <div className="mt-3">
          <EventState state={event.state} />
        </div>
      </PageIntro>
      <div className="site-width grid gap-10 items-start pb-10 md:grid-cols-[2fr_1fr] md:pb-14">
        <div className="space-y-8">
          <ContentImage item={event} preload />
          <div className="panel panel-feature">
            <Prose>{event.description}</Prose>
          </div>
        </div>
        <div className="panel space-y-6 px-6.5 py-7">
          <dl className="space-y-5 text-base [&_dt]:text-sm [&_dt]:text-label">
            {event.venue && (
              <div>
                <dt>Where</dt>
                <dd>{event.venue}</dd>
              </div>
            )}
            {event.online_url && open && (
              <div>
                <dt>Online</dt>
                <dd>
                  <a href={event.online_url} className="underline underline-offset-4">
                    Join online
                  </a>
                </dd>
              </div>
            )}
            {event.program && (
              <div>
                <dt>Program</dt>
                <dd>
                  <Link href={`/programs/${event.program.slug}`} className="underline underline-offset-4">
                    {event.program.title}
                  </Link>
                </dd>
              </div>
            )}
            {event.accessibility_contact && (
              <div>
                <dt>Accessibility contact</dt>
                <dd className="break-words">{event.accessibility_contact}</dd>
              </div>
            )}
          </dl>
          {event.rsvp_url && open && (
            <Button asChild>
              <a href={event.rsvp_url}>RSVP</a>
            </Button>
          )}
        </div>
      </div>
      {event.recap && (
        <Section id="recap" title="What happened">
          <div className="panel panel-feature mx-auto max-w-3xl">
            <Prose>{event.recap}</Prose>
          </div>
        </Section>
      )}
    </article>
  );
}
