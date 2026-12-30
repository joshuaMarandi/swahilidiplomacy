"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { optionLabel, text } from "@/i18n";
import { putFile } from "@/lib/upload-client";
import { deleteFile, finishFileUpload, showFile, startFileUpload } from "@/staff/actions";
import type { ArchiveFile } from "@/staff/data";
import { ConfirmButton } from "./confirm-button";
import { StatusChip } from "./value";

const accept = "image/jpeg,image/png,image/webp,audio/*,video/mp4,video/webm,application/pdf";
const megabytes = (bytes: number | null) => (bytes ? `${(bytes / 1_048_576).toFixed(1)} MB` : "");

function AddFile({ record }: { record: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("file") as File;
    if (!file.size) return;
    start(async () => {
      try {
        const begun = await startFileUpload(record, { name: file.name, type: file.type, size: file.size }, String(form.get("kind")));
        if (!begun.ok) return void toast.error(begun.message);
        await putFile(begun.slot.url, file);
        const checked = await finishFileUpload(begun.slot.id);
        if (!checked.ok) return void toast.error(checked.message);
        toast.success(text.toast.uploaded);
        setOpen(false);
        router.refresh();
      } catch {
        toast.error(text.toast.failed);
      }
    });
  };
  return (
    <>
      <Button variant="outline" className="no-print" onClick={() => setOpen(true)}><Upload aria-hidden="true" />{text.files.addTitle}</Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent onInteractOutside={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{text.files.addTitle}</DialogTitle>
            <DialogDescription>{text.files.rules}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="file-kind">{text.files.kind}</Label>
              <NativeSelect id="file-kind" name="kind" aria-describedby="file-kind-help">
                <NativeSelectOption value="media">{optionLabel("media")}</NativeSelectOption>
                <NativeSelectOption value="consent">{optionLabel("consent")}</NativeSelectOption>
              </NativeSelect>
              <p id="file-kind-help" className="text-sm text-muted-foreground">{text.files.consentPrivate}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="file-file">{text.files.file}</Label>
              <Input id="file-file" name="file" type="file" required accept={accept} className="py-2" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>{text.actions.cancel}</Button>
              <Button type="submit" disabled={busy}>{busy ? text.actions.uploading : text.actions.upload}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ShowFile({ file }: { file: ArchiveFile }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      const result = await showFile(file.id, true, String(form.get("alt")), String(form.get("caption")));
      if (!result.ok) return void toast.error(result.message);
      toast.success(text.toast.saved);
      setOpen(false);
      router.refresh();
    });
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>{text.files.show}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onInteractOutside={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{text.files.describeTitle}</DialogTitle>
            <DialogDescription>{file.original_name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="file-alt">{text.fields.alt_text}</Label>
              <Textarea id="file-alt" name="alt" required maxLength={500} defaultValue={file.alt_text ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="file-caption">{text.fields.caption}</Label>
              <Input id="file-caption" name="caption" maxLength={500} defaultValue={file.caption ?? ""} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>{text.actions.cancel}</Button>
              <Button type="submit" disabled={busy}>{busy ? text.actions.saving : text.files.show}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Files of an archive record. On a contribution they can only be looked at. */
export function FilesPanel({ files, record }: { files: ArchiveFile[]; record?: string }) {
  const router = useRouter();
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base">{text.record.files}</h2>
        {record && <AddFile record={record} />}
      </div>
      {files.length === 0 && <p className="text-muted-foreground">{text.files.none}</p>}
      <ul className="space-y-2">
        {files.map((file) => (
          <li key={file.id} className="flex flex-wrap items-center gap-3 rounded-md border bg-card p-3">
            {file.scan_state === "clean" && file.mime_type.startsWith("image/") && (
              // eslint-disable-next-line @next/next/no-img-element -- private file, served only to staff
              <img src={`/staff/files/${file.id}`} alt="" className="size-14 rounded object-cover" />
            )}
            <div className="mr-auto min-w-0">
              <p className="break-all font-medium">{file.original_name}</p>
              <p className="text-sm text-muted-foreground">
                {[optionLabel(file.kind), megabytes(file.byte_size), file.is_public && text.files.onWebsite].filter(Boolean).join(", ")}
              </p>
            </div>
            <StatusChip value={file.scan_state} />
            <div className="no-print flex flex-wrap gap-2">
              {file.scan_state === "clean" && (
                <Button asChild variant="ghost" className="size-11 p-0 sm:p-0">
                  <a href={`/staff/files/${file.id}?download=1`} aria-label={`${text.actions.download}: ${file.original_name}`}><Download aria-hidden="true" /></a>
                </Button>
              )}
              {record && file.kind === "media" && file.scan_state === "clean" && !file.is_public && <ShowFile file={file} />}
              {record && file.is_public && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    const result = await showFile(file.id, false, "", "");
                    if (result.ok) toast.success(text.toast.unpublished);
                    else toast.error(result.message);
                    router.refresh();
                  }}
                >
                  {text.files.hide}
                </Button>
              )}
              {record && (
                <ConfirmButton
                  variant="ghost"
                  danger
                  title={text.files.deleteTitle}
                  description={text.files.deleteText}
                  action={text.actions.delete}
                  done={text.toast.deleted}
                  run={() => deleteFile(file.id)}
                  then={() => router.refresh()}
                >
                  {text.actions.delete}
                </ConfirmButton>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
