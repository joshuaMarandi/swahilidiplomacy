import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { moduleText, text } from "@/i18n";
import { mediaUrl } from "@/lib/content";
import { sessionClient } from "@/lib/supabase/server";
import { getFiles, getHistory, getRow, listRows, PAGE_SIZE, programChoices, type RawParams } from "@/staff/data";
import { getModule } from "@/staff/session";
import { DataTable } from "./data-table";
import { PageHeader } from "./providers";
import { NewRecord } from "./record-form";
import { RecordView } from "./record-view";

// One set of pages serves every module. What differs is in src/staff/modules.ts.

const imageBase = mediaUrl("");

export async function ModuleListPage({ moduleKey, params }: { moduleKey: string; params: RawParams }) {
  const found = await getModule(moduleKey);
  if (!found) notFound();
  const { config } = found;
  const { rows, count, page } = await listRows(config, params);
  // Only what the table shows goes to the browser.
  const keys = ["id", "time_zone", "email", ...config.columns.map(({ key }) => key)];
  const slim = rows.map((row) => Object.fromEntries(keys.filter((key) => key in row).map((key) => [key, row[key]])));
  return (
    <>
      {config.create && (
        <PageHeader>
          <Button asChild>
            <Link href={`/staff/${moduleKey}/new`} scroll={false}>
              <Plus aria-hidden="true" />
              {text.record.formTitleNew(moduleText(moduleKey).one)}
            </Link>
          </Button>
        </PageHeader>
      )}
      <DataTable moduleKey={moduleKey} rows={slim} count={count} page={page} pageSize={PAGE_SIZE} />
    </>
  );
}

const usesPrograms = (key: string) => key === "events";

export async function NewRecordPage({ moduleKey }: { moduleKey: string }) {
  const found = await getModule(moduleKey);
  if (!found?.config.create) notFound();
  return (
    <NewRecord moduleKey={moduleKey} programs={usesPrograms(moduleKey) ? await programChoices() : []} imageBase={imageBase} />
  );
}

async function linkedRecord(contribution: string) {
  const supabase = await sessionClient();
  const { data } = await supabase.from("archive_records").select("id").eq("contribution_id", contribution).maybeSingle();
  return data?.id ?? null;
}

export async function RecordPage({ moduleKey, id, edit }: { moduleKey: string; id: string; edit: boolean }) {
  const found = await getModule(moduleKey);
  if (!found) notFound();
  const { config } = found;
  const row = await getRow(config, id);
  if (!row) notFound();
  const [history, files, programs, linked] = await Promise.all([
    moduleKey === "audit" ? [] : getHistory(moduleKey === "users" ? "profiles" : config.table, id),
    moduleKey === "records" ? getFiles("record_id", id) : moduleKey === "contributions" ? getFiles("contribution_id", id) : [],
    usesPrograms(moduleKey) ? programChoices() : [],
    moduleKey === "contributions" ? linkedRecord(id) : null,
  ]);
  return (
    <RecordView
      key={id}
      moduleKey={moduleKey}
      row={row}
      history={history}
      files={files}
      programs={programs}
      imageBase={imageBase}
      startEditing={edit}
      linkedRecord={linked}
    />
  );
}
