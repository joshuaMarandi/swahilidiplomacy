import { text } from "@/i18n";
import { RecordSkeleton } from "@/components/staff/skeletons";
import { DialogTitle } from "@/components/ui/dialog";

export default function Loading() {
  return (
    <>
      <DialogTitle className="sr-only">{text.shell.loading}</DialogTitle>
      <RecordSkeleton />
    </>
  );
}
