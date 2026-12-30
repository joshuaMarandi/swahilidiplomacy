import { Prose } from "@/components/site/prose";
import { optionLabel, text } from "@/i18n";
import { cn } from "@/lib/utils";
import { countryNames, type Column, type Field } from "@/staff/modules";
import type { Row } from "@/staff/values";

const good = ["published", "done", "approved", "granted", "clean"];
const urgent = ["new", "received", "needs_clarification"];

export function StatusChip({ value }: { value: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        good.includes(value) && "border-transparent bg-[#143C32] text-[#FAF3DF] dark:bg-[#D6BA70] dark:text-[#143C32]",
        urgent.includes(value) && "border-transparent bg-gold text-[#143C32]",
      )}
    >
      {optionLabel(value)}
    </span>
  );
}

export const formatDate = (value: unknown, timeZone?: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(String(value)));

/** A value as plain text: for tables, exports and printing. */
export function plain(row: Row, { key, kind }: Column): string {
  const value = row[key];
  if (key === "program") return (value as { title: string } | null)?.title ?? "";
  if (value == null || value === "") return "";
  if (kind === "date") return formatDate(value, key === "starts_at" ? String(row.time_zone ?? "UTC") : undefined);
  if (kind === "yes_no") return value ? text.table.yes : text.table.no;
  if (kind === "option" || kind === "status") return optionLabel(String(value));
  if (Array.isArray(value)) return value.map((item) => optionLabel(String(item))).join(", ");
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

export function CellValue({ row, column }: { row: Row; column: Column }) {
  const value = row[column.key];
  if (column.kind === "status" && value) return <StatusChip value={String(value)} />;
  // Dates follow the reader's own clock, which the server cannot know.
  if (column.kind === "date" && value) return <time suppressHydrationWarning dateTime={String(value)}>{plain(row, column)}</time>;
  const shown = plain(row, column);
  if (!shown) return <span className="text-muted-foreground">–</span>;
  return column.kind === "code" ? <code className="font-mono text-[0.9em]">{shown}</code> : shown;
}

/** One form field as it reads in the record view. */
export function FieldValue({ row, field, imageBase }: { row: Row; field: Field; imageBase: string }) {
  const value = row[field.name];
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) {
    return <span className="text-muted-foreground">{text.record.empty}</span>;
  }
  switch (field.type) {
    case "markdown":
      return <Prose>{String(value)}</Prose>;
    case "image":
      // eslint-disable-next-line @next/next/no-img-element -- a small staff-only picture
      return <img src={`${imageBase}${value}`} alt={String(row.image_alt ?? "")} className="max-h-48 rounded-md border" />;
    case "switch":
      return value ? text.table.yes : text.table.no;
    case "datetime":
      return `${formatDate(value, String(row.time_zone))} (${String(row.time_zone).replaceAll("_", " ")})`;
    case "confirm":
      return <time suppressHydrationWarning dateTime={String(value)}>{formatDate(value)}</time>;
    case "url":
      return <a href={String(value)} rel="noreferrer" target="_blank" className="break-all underline underline-offset-4">{String(value)}</a>;
    case "tags":
      return (value as string[]).map(optionLabel).join(", ");
    case "select":
      if (field.options === "programs") return plain(row, { key: "program" });
      if (field.options === "countries") return countryNames[String(value)];
      return field.options === "time_zones" ? String(value).replaceAll("_", " ") : optionLabel(String(value));
    default:
      return <span className="whitespace-pre-line break-words">{String(value)}</span>;
  }
}
