import type { Metadata } from "next";
import { ModuleListPage } from "@/components/staff/module-pages";
import { moduleText } from "@/i18n";

type Props = PageProps<"/staff/[module]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: moduleText((await params).module)?.title };
}

export default async function Page({ params, searchParams }: Props) {
  return <ModuleListPage moduleKey={(await params).module} params={await searchParams} />;
}
