import { NewRecordPage, RecordPage } from "@/components/staff/module-pages";

type Props = { params: Promise<{ module: string; id: string }>; searchParams: Promise<{ edit?: string }> };

// "new" is handled here too: Next gives a separate intercepting "new" folder
// lower priority than [id], so its dialog would never open.
export default async function Page({ params, searchParams }: Props) {
  const { module, id } = await params;
  if (id === "new") return <NewRecordPage moduleKey={module} />;
  return <RecordPage moduleKey={module} id={id} edit={(await searchParams).edit === "1"} />;
}
