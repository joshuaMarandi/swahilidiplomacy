"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Pencil, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { fieldLabel, moduleText, optionLabel, text } from "@/i18n";
import { createArchiveRecord, deleteRecord, resetTwoStep, setStatus } from "@/staff/actions";
import type { ArchiveFile, HistoryEntry } from "@/staff/data";
import { modules, nextStates, type Column, type ModuleConfig, type ModuleKey } from "@/staff/modules";
import type { Row } from "@/staff/values";
import { ConfirmButton } from "./confirm-button";
import { FilesPanel } from "./files-panel";
import { useStaff } from "./providers";
import { RecordForm } from "./record-form";
import { RecordBody, RecordTitle, useInDialog } from "./route-dialog";
import { CellValue, FieldValue, formatDate, StatusChip } from "./value";

export type RecordViewProps = {
  moduleKey: string;
  row: Row;
  history: HistoryEntry[];
  files: ArchiveFile[];
  programs: { value: string; label: string }[];
  imageBase: string;
  startEditing: boolean;
  /** The archive record made from this contribution, if there is one. */
  linkedRecord: string | null;
};

function History({ entries }: { entries: HistoryEntry[] }) {
  const words: Record<string, string> = { insert: text.record.created, update: text.record.changed, delete: text.record.deleted };
  return (
    <section className="space-y-3">
      <h2 className="text-base">{text.record.history}</h2>
      {entries.length === 0 && <p className="text-muted-foreground">{text.record.noHistory}</p>}
      <ol className="space-y-2 border-l-2 pl-4 text-sm">
        {entries.map((entry) => (
          <li key={entry.id}>
            <span className="font-medium">{entry.actor ?? text.record.system}</span>{" "}
            {entry.action === "update" && entry.new_state ? (
              <>{text.record.setTo} <StatusChip value={entry.new_state} /></>
            ) : (
              <>{words[entry.action]} {entry.action === "update" && entry.fields.map((name) => fieldLabel(name).toLowerCase()).join(", ")}</>
            )}
            <time suppressHydrationWarning dateTime={entry.occurred_at} className="block text-muted-foreground">{formatDate(entry.occurred_at)}</time>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function RecordView({ moduleKey, row, history, files, programs, imageBase, startEditing, linkedRecord }: RecordViewProps) {
  const config = modules[moduleKey as ModuleKey] as ModuleConfig;
  const router = useRouter();
  const inDialog = useInDialog();
  const staff = useStaff();
  const id = String(row.id);
  const name = config.key === "audit" ? optionLabel(String(row.table_name)) : String(row[config.title] || row.email || row.id);
  const isSelf = config.key === "users" && id === staff.id;
  const canEdit = config.edit && !isSelf;
  const [editing, setEditing] = useState(startEditing && Boolean(canEdit));
  const status = config.statusField ? String(row[config.statusField]) : null;

  const leave = () => {
    if (inDialog) router.back();
    else router.push(`/staff/${config.key}`);
    router.refresh();
  };
  const refresh = () => router.refresh();
  const move = (to: string, words: { title: string; description: string; action: string; done: string }, primary = false) => (
    <ConfirmButton
      key={to}
      variant={primary ? "default" : "outline"}
      danger={to === "rejected"}
      run={() => setStatus(config.key, id, to)}
      then={refresh}
      {...words}
    >
      {words.action}
    </ConfirmButton>
  );

  const actions = (
    <>
      {canEdit && <Button variant="outline" onClick={() => setEditing(true)}><Pencil aria-hidden="true" />{text.actions.edit}</Button>}
      <Button variant="ghost" className="px-3 sm:px-3" onClick={() => window.print()}><Printer aria-hidden="true" />{text.actions.print}</Button>
      {config.delete && (
        <ConfirmButton
          variant="ghost"
          danger
          title={text.confirm.deleteTitle(name)}
          description={text.confirm.deleteText}
          action={text.actions.delete}
          done={text.toast.deleted}
          run={() => deleteRecord(config.key, id)}
          then={leave}
        >
          {text.actions.delete}
        </ConfirmButton>
      )}
    </>
  );

  const review = () => {
    if (config.publish && status) {
      return (
        <>
          <Button asChild variant="outline">
            <a href={`/staff/preview/${config.key}/${id}`} target="_blank"><Eye aria-hidden="true" />{text.actions.preview}</a>
          </Button>
          {status === "draft"
            ? move("published", { title: text.confirm.publishTitle(name), description: text.confirm.publishText, action: text.actions.publish, done: text.toast.published }, true)
            : move("draft", { title: text.confirm.unpublishTitle(name), description: text.confirm.unpublishText, action: text.actions.unpublish, done: text.toast.unpublished })}
          {status === "published" && config.publicPath && (
            <Button asChild variant="link"><a href={`${config.publicPath}/${row.slug}`} target="_blank">{text.actions.viewOnSite}</a></Button>
          )}
        </>
      );
    }
    if (config.key === "contributions") {
      return (
        <>
          {linkedRecord ? (
            <Button asChild><Link href={`/staff/records/${linkedRecord}`}>{text.record.openRecord}</Link></Button>
          ) : (
            status === "approved" && (
              <Button
                title={text.record.createRecordHelp}
                onClick={async () => {
                  const result = await createArchiveRecord(id);
                  if (!result.ok) return void toast.error(result.message);
                  toast.success(text.toast.created);
                  // A full load, so the record is not a dialog on top of this one.
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                  window.location.assign(`/staff/records/${result.id}`);
                }}
              >
                {text.record.createRecord}
              </Button>
            )
          )}
          {nextStates[status!].map((to) =>
            move(to, {
              title: text.confirm.stateTitle(optionLabel(to)),
              description: ["withdrawn", "restricted", "rejected"].includes(to) ? text.confirm.hideText : text.confirm.stateText,
              action: optionLabel(to),
              done: text.toast.moved,
            }),
          )}
        </>
      );
    }
    return config.statuses!.filter((to) => to !== status).map((to) =>
      move(to, { title: text.confirm.stateTitle(optionLabel(to)), description: text.confirm.stateText, action: optionLabel(to), done: text.toast.moved }),
    );
  };

  const shown = (config.view ?? []) as Column[];
  const fields = config.fields.filter((field) => !shown.some(({ key }) => key === field.name));

  return (
    <>
      <RecordTitle actions={actions}>{name}</RecordTitle>
      <RecordBody>
        <div className="space-y-8">
          {isSelf && <p className="rounded-md border bg-card px-4 py-3">{text.users.self}</p>}
          {config.key === "users" && !isSelf && (
            <ConfirmButton
              title={text.users.resetTitle(name)}
              description={text.users.resetText}
              action={text.actions.confirm}
              done={text.toast.saved}
              run={() => resetTwoStep(id)}
            >
              {text.users.resetTwoStep}
            </ConfirmButton>
          )}
          {status && (
            <section className="space-y-3 rounded-lg border bg-card p-4">
              <h2 className="flex flex-wrap items-center gap-3 text-base">{text.record.approval} <StatusChip value={status} /></h2>
              <div className="no-print flex flex-wrap gap-2">{review()}</div>
            </section>
          )}
          <section>
            <h2 className="sr-only">{text.record.details}</h2>
            <dl className="divide-y">
              {shown.map((column) => (
                <div key={column.key} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                  <dt className="text-sm text-muted-foreground">{fieldLabel(column.key)}</dt>
                  <dd className="min-w-0 whitespace-pre-wrap break-words"><CellValue row={row} column={column} /></dd>
                </div>
              ))}
              {fields.map((field) => (
                <div key={field.name} className="grid gap-1 py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
                  <dt className="text-sm text-muted-foreground">{fieldLabel(field.name)}</dt>
                  <dd className="min-w-0"><FieldValue row={row} field={field} imageBase={imageBase} /></dd>
                </div>
              ))}
            </dl>
          </section>
          {(config.key === "records" || config.key === "contributions") && (
            <FilesPanel files={files} record={config.key === "records" ? id : undefined} />
          )}
          {config.key !== "audit" && <History entries={history} />}
        </div>
      </RecordBody>

      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetContent className="w-full gap-0 sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()}>
          <SheetHeader className="border-b pr-15">
            <SheetTitle className="text-lg">{text.record.formTitleEdit(moduleText(config.key).one)}</SheetTitle>
            <SheetDescription>{name}</SheetDescription>
          </SheetHeader>
          <RecordForm
            moduleKey={config.key}
            row={row}
            programs={programs}
            imageBase={imageBase}
            onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              refresh();
            }}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
