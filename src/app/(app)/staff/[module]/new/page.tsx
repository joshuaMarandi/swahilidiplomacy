import { NewRecordPage } from "@/components/staff/module-pages";

export default async function Page({ params }: PageProps<"/staff/[module]/new">) {
  return <NewRecordPage moduleKey={(await params).module} />;
}
