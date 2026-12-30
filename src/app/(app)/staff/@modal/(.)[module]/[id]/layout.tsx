import { RouteDialog } from "@/components/staff/route-dialog";

type Props = { children: React.ReactNode; params: Promise<{ id: string }> };

export default async function Layout({ children, params }: Props) {
  return <RouteDialog form={(await params).id === "new"}>{children}</RouteDialog>;
}
