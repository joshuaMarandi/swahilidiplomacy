import "server-only";
import { z } from "zod";
import { sessionClient } from "@/lib/supabase/server";
import type { ModuleConfig } from "./modules";
import type { Row } from "./values";

export const PAGE_SIZE = 25;
export const EXPORT_LIMIT = 5000;

const day = z.string().regex(/^\d{4}-\d\d-\d\d$/).optional().catch(undefined);
const listParams = z.object({
  q: z.string().max(100).optional().catch(undefined),
  status: z.string().optional().catch(undefined),
  from: day,
  to: day,
  sort: z.string().optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

export type RawParams = Record<string, string | string[] | undefined>;

async function query(config: ModuleConfig, raw: RawParams, range: [number, number], count: boolean) {
  const params = listParams.parse(raw);
  const supabase = await sessionClient();
  const options = count ? ({ count: "exact" } as const) : undefined;
  let request =
    config.source === "function"
      ? supabase.rpc(config.table, {}, options).select("*")
      : supabase.from(config.table).select(config.select ?? "*", options);

  // Characters with a meaning in the filter language are dropped, not escaped.
  const words = (params.q ?? "").toLowerCase().replace(/[%_*,()"'\\:]/g, " ").split(/\s+/).filter(Boolean).slice(0, 6);
  for (const word of words) request = request.or(config.search.map((column) => `${column}.ilike.%${word}%`).join(","));

  if (config.statusField && params.status && config.statuses?.includes(params.status)) {
    request = request.eq(config.statusField, params.status);
  }
  for (const { key, options: choices } of config.filters ?? []) {
    const chosen = raw[`f_${key}`];
    if (typeof chosen === "string" && choices.includes(chosen)) request = request.eq(key, chosen);
  }
  if (config.dateField && params.from) request = request.gte(config.dateField, params.from);
  if (config.dateField && params.to) {
    const end = new Date(`${params.to}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    request = request.lt(config.dateField, end.toISOString());
  }
  const sortable = config.columns.find(({ key, sortable }) => sortable && key === params.sort);
  request = request.order(sortable?.key ?? config.order.column, {
    ascending: sortable ? params.dir !== "desc" : config.order.ascending,
    nullsFirst: false,
  });
  if (config.key !== "audit") request = request.order("id");
  const result = await request.range(...range);
  // Asking for a page past the end is not an error to the person reading.
  if (result.error && result.error.code !== "PGRST103") throw new Error(`${config.key} could not be loaded: ${result.error.message}`);
  return { rows: (result.data ?? []) as unknown as Row[], count: result.count ?? 0, page: params.page };
}

export async function listRows(config: ModuleConfig, raw: RawParams) {
  const page = listParams.parse(raw).page;
  return query(config, raw, [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1], true);
}

/** Every matching row, in batches, for exports and printing. */
export async function allRows(config: ModuleConfig, raw: RawParams) {
  const rows: Row[] = [];
  for (let start = 0; start < EXPORT_LIMIT; start += 1000) {
    const batch = (await query(config, raw, [start, start + 999], false)).rows;
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  return rows;
}

export async function getRow(config: ModuleConfig, id: string): Promise<Row | null> {
  if (!(config.key === "audit" ? /^\d{1,18}$/ : /^[0-9a-f-]{36}$/).test(id)) return null;
  const supabase = await sessionClient();
  const request =
    config.source === "function"
      ? supabase.rpc(config.table).select("*")
      : supabase.from(config.table).select(config.select ?? "*");
  const { data, error } = await request.eq("id", id).maybeSingle();
  if (error) throw new Error(`Record could not be loaded: ${error.message}`);
  return data as unknown as Row | null;
}

export type HistoryEntry = {
  id: number; occurred_at: string; actor: string | null; action: string; fields: string[]; new_state: string | null;
};

export async function getHistory(table: string, id: string) {
  const supabase = await sessionClient();
  const { data, error } = await supabase.rpc("record_history", { of_table: table, of_record: id });
  if (error) throw new Error(`History could not be loaded: ${error.message}`);
  return data as HistoryEntry[];
}

export type ArchiveFile = {
  id: string; kind: "media" | "consent"; original_name: string; mime_type: string; byte_size: number | null;
  scan_state: string; is_public: boolean; alt_text: string | null; caption: string | null;
};

export async function getFiles(column: "record_id" | "contribution_id", id: string) {
  const supabase = await sessionClient();
  const { data, error } = await supabase
    .from("archive_files")
    .select("id, kind, original_name, mime_type, byte_size, scan_state, is_public, alt_text, caption")
    .eq(column, id)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error(`Files could not be loaded: ${error.message}`);
  return data as ArchiveFile[];
}

export type Choice = { value: string; label: string };

export async function programChoices(): Promise<Choice[]> {
  const supabase = await sessionClient();
  const { data, error } = await supabase.from("programs").select("id, title").order("title");
  if (error) throw new Error(`Programs could not be loaded: ${error.message}`);
  return data.map(({ id, title }) => ({ value: id, label: title }));
}
