import { RecordPage } from "@/components/staff/module-pages";

export default async function Page({ params, searchParams }: PageProps<"/staff/[module]/[id]">) {
  const { module, id } = await params;
  return <RecordPage moduleKey={module} id={id} edit={(await searchParams).edit === "1"} />;
}
