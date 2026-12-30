import { notFound } from "next/navigation";
import { EventView } from "@/components/views/event-view";
import { getEvents } from "@/lib/content";
import { formatEventTime } from "@/lib/events";
import { pageMetadata } from "@/lib/site";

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
  return <EventView event={await getEvent(props)} />;
}
