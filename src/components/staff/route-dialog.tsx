"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "./providers";

const InDialog = createContext(false);
export const useInDialog = () => useContext(InDialog);

/** Shows a route over the list it was opened from. Closing goes back to that list as it was. */
export function RouteDialog({ form, children }: { form?: boolean; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Dialog open onOpenChange={(open) => !open && router.back()}>
      <DialogContent
        data-print-only=""
        className="flex max-h-[92svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
        // A stray click must never throw away a form.
        onInteractOutside={(event) => form && event.preventDefault()}
      >
        <DialogDescription className="sr-only">{" "}</DialogDescription>
        <InDialog.Provider value>{children}</InDialog.Provider>
      </DialogContent>
    </Dialog>
  );
}

/** The record's name: the dialog's heading, or the page title in the top bar. */
export function RecordTitle({ children, actions }: { children: string; actions?: React.ReactNode }) {
  if (!useInDialog()) return <PageHeader title={children}>{actions}</PageHeader>;
  return (
    <div className="flex flex-none flex-wrap items-center gap-2 border-b py-3 pl-5 pr-15">
      <DialogTitle className="mr-auto min-w-0 break-words py-2 text-lg">{children}</DialogTitle>
      <div className="no-print flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

/** Scrolls inside the dialog; on its own page it is an ordinary block. */
export function RecordBody({ children }: { children: React.ReactNode }) {
  const inDialog = useInDialog();
  return <div className={inDialog ? "min-h-0 flex-1 overflow-y-auto p-5 print:overflow-visible" : "print:p-0"}>{children}</div>;
}
