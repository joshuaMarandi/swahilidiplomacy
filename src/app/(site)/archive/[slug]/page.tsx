import { notFound } from "next/navigation";
import { RecordPageView } from "@/components/views/archive-views";
import { getRecord, getRecordFiles, getRecordsByCode, getRecordSlugs } from "@/lib/archive";
import { pageMetadata } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

const find = async ({ params }: Props) => (await getRecord((await params).slug)) ?? notFound();

export const generateStaticParams = () => getRecordSlugs();

export async function generateMetadata(props: Props) {
  const record = await find(props);
  return pageMetadata(record.title, record.summary, `/archive/${record.slug}`);
}

export default async function RecordPage(props: Props) {
  const record = await find(props);
  const [files, related] = await Promise.all([getRecordFiles(record.id), getRecordsByCode(record.related_codes)]);
  return <RecordPageView record={record} files={files} related={related} />;
}
