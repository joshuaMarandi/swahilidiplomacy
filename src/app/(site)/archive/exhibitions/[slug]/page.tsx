import { notFound } from "next/navigation";
import { ExhibitionView } from "@/components/views/archive-views";
import { getExhibitions, getRecordsByCode } from "@/lib/archive";
import { pageMetadata } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

async function find({ params }: Props) {
  const { slug } = await params;
  return (await getExhibitions()).find((exhibition) => exhibition.slug === slug) ?? notFound();
}

export const generateStaticParams = async () => (await getExhibitions()).map(({ slug }) => ({ slug }));

export async function generateMetadata(props: Props) {
  const { title, summary, slug } = await find(props);
  return pageMetadata(title, summary, `/archive/exhibitions/${slug}`);
}

export default async function ExhibitionPage(props: Props) {
  const exhibition = await find(props);
  return <ExhibitionView exhibition={exhibition} records={await getRecordsByCode(exhibition.record_codes)} />;
}
