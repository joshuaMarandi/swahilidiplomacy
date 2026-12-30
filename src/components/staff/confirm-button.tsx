"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { text } from "@/i18n";
import type { Result } from "@/staff/actions";

type Confirm = {
  title: string;
  description: string;
  action: string;
  done: string;
  danger?: boolean;
  run: () => Promise<Result>;
  then?: () => void;
};

/** Asks first, shows progress, then says what happened. */
export function ConfirmDialog({ open, onOpenChange, title, description, action, done, danger, run, then }: Confirm & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [busy, start] = useTransition();
  const go = () =>
    start(async () => {
      try {
        const result = await run();
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success(done);
        onOpenChange(false);
        then?.();
      } catch {
        toast.error(text.toast.failed);
      }
    });
  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{text.actions.cancel}</AlertDialogCancel>
          <Button variant={danger ? "destructive" : "default"} disabled={busy} onClick={go}>
            {busy ? text.actions.working : action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ConfirmButton({ children, variant = "outline", ...confirm }: Confirm & {
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>{children}</Button>
      <ConfirmDialog open={open} onOpenChange={setOpen} {...confirm} />
    </>
  );
}
