import { notFound } from "next/navigation";
import { ProgramView } from "@/components/views/program-view";
import { getEvents, getPrograms } from "@/lib/content";
import { splitEvents } from "@/lib/events";
import { pageMetadata } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

async function getProgram({ params }: Props) {
  const { slug } = await params;
  return (await getPrograms()).find((program) => program.slug === slug) ?? notFound();
}

export async function generateStaticParams() {
  return (await getPrograms()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: Props) {
  const program = await getProgram(props);
  return pageMetadata(program.title, program.summary, `/programs/${program.slug}`);
}

export default async function ProgramPage(props: Props) {
  const program = await getProgram(props);
  const events = (await getEvents()).filter((event) => event.program?.slug === program.slug);
  const { upcoming } = splitEvents(events);

  return <ProgramView program={program} upcoming={upcoming} />;
}
