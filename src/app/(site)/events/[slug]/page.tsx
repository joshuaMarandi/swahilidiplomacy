import { notFound } from "next/navigation";
import { StructuredData } from "@/components/site/structured-data";
import { EventView } from "@/components/views/event-view";
import { getEvents } from "@/lib/content";
import { formatEventTime } from "@/lib/events";
import { pageMetadata } from "@/lib/site";
import { eventData } from "@/lib/structured-data";

type Props = { params: Promise<{ slug: string }> };

async function getEvent({ params }: Props) {
  const { slug } = await params;
  return (await getEvents()).find((event) => event.slug === slug) ?? notFound();
}

export async function generateStaticParams() {
  return (await getEvents()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: Props) {
  const event = await getEvent(props);
  return pageMetadata(event.title, `${event.title}, ${formatEventTime(event)}`, `/events/${event.slug}`);
}

export default async function EventPage(props: Props) {
  const event = await getEvent(props);
  return (
    <>
      <StructuredData data={eventData(event)} />
      <EventView event={event} />
    </>
  );
}
