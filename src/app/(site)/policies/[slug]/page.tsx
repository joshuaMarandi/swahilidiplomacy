import { notFound } from "next/navigation";
import { PolicyView } from "@/components/views/page-view";
import { getPages } from "@/lib/content";
import { pageMetadata } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

const getPolicies = async () => (await getPages()).filter((page) => page.kind === "policy");

async function getPolicy({ params }: Props) {
  const { slug } = await params;
  return (await getPolicies()).find((policy) => policy.slug === slug) ?? notFound();
}

export async function generateStaticParams() {
  return (await getPolicies()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata(props: Props) {
  const policy = await getPolicy(props);
  return pageMetadata(policy.title, policy.summary, `/policies/${policy.slug}`);
}

export default async function PolicyPage(props: Props) {
  return <PolicyView page={await getPolicy(props)} />;
}
