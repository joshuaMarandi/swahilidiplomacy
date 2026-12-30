import Link from "next/link";
import { Button } from "@/components/ui/button";
import { text } from "@/i18n";

export default function StaffNotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <p>{text.record.notFound}</p>
      <Button asChild><Link href="/staff">{text.shell.dashboard}</Link></Button>
    </div>
  );
}
