import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ClubEvent } from "@/lib/content";
import { eventDay, formatEventTime } from "@/lib/events";

export function EventState({ state }: { state: ClubEvent["state"] }) {
  if (state === "scheduled") return null;
  return (
    <span className="inline-block rounded-full border border-gold px-3 py-0.5 text-sm text-label">
      {state === "cancelled" ? "Cancelled" : "Postponed"}
    </span>
  );
}

export function EventList({ events }: { events: ClubEvent[] }) {
  return (
    <ul className="mx-auto grid max-w-4xl gap-4.5">
      {events.map((event) => {
        const { month, day, year } = eventDay(event);
        return (
          <li
            key={event.slug}
            className="panel panel-link grid grid-cols-[3.5rem_1fr] items-center gap-5 px-6 py-6 sm:grid-cols-[4rem_1fr_auto]"
          >
            <p aria-hidden="true" className="text-center text-sm leading-tight text-label">
              <span className="block">{month}</span>
              <span className="block text-3xl font-semibold text-strong">{day}</span>
              <span className="block">{year}</span>
            </p>
            <div className="space-y-1">
              <h3 className="text-[1.1875rem] leading-snug">
                <Link href={`/events/${event.slug}`} className="after:absolute after:inset-0 after:rounded-lg">
                  {event.title}
                </Link>
              </h3>
              <EventState state={event.state} />
              <p className="text-base text-muted-foreground">{formatEventTime(event)}</p>
              <p className="text-base text-muted-foreground">{event.venue ?? "Online"}</p>
            </div>
            <ArrowRight aria-hidden="true" className="card-arrow hidden size-5 text-label sm:block" />
          </li>
        );
      })}
    </ul>
  );
}
