import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { BaobabItem, CultureTopic } from "@/components/baobab/types";
import { columns, image, notSetUp, read, supabase } from "./content";
import { site } from "./site";
import { hasDatabase, supabaseKey, supabaseUrl } from "./supabase/env";
import { serviceClient } from "./supabase/server";

// Public reading only. The database returns published records, and only the
// columns the public may see, whatever is asked for here.

const cardSchema = z.object({
  code: z.string(),
  slug: z.string(),
  title: z.string(),
  collection: z.string(),
  format: z.string(),
  summary: z.string(),
  languages: z.array(z.string()),
  origin: z.string().nullable(),
  credit: z.string(),
});

const recordSchema = cardSchema.extend({
  id: z.string(),
  cultural_context: z.string(),
  transcript: z.string(),
  translation: z.string(),
  tags: z.array(z.string()),
  record_date: z.string().nullable(),
  rights_statement: z.string(),
  access_statement: z.string(),
  citation: z.string().nullable(),
  related_codes: z.array(z.string()),
});

const fileSchema = z.object({
  id: z.string(), mime_type: z.string(), alt_text: z.string().nullable(), caption: z.string().nullable(),
});

export const exhibitionSchema = z.object({
  slug: z.string(), title: z.string(), summary: z.string(), body: z.string(), record_codes: z.array(z.string()), ...image,
});

const facetSchema = z.object({ languages: z.array(z.string()), topics: z.array(z.string()), origins: z.array(z.string()) });

export type RecordCard = z.infer<typeof cardSchema>;
export type ArchiveRecord = z.infer<typeof recordSchema>;
export type RecordFile = z.infer<typeof fileSchema>;
export type Exhibition = z.infer<typeof exhibitionSchema>;
export { recordSchema };

export const ARCHIVE_PAGE = 24;
export type ArchiveSearch = {
  q: string; collection: string; language: string; format: string; topic: string; origin: string; page: number;
};

// Searches are typed by visitors, so their answers are not kept.
const live = hasDatabase
  ? createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    })
  : null;

export async function searchArchive({ q, collection, language, format, topic, origin, page }: ArchiveSearch) {
  if (!live) return { records: [], count: 0 };
  let query = live.from("archive_records").select(columns(cardSchema), { count: "exact" }).eq("status", "published");
  for (const word of q.toLowerCase().replace(/[%_*\\]/g, " ").split(/\s+/).filter(Boolean).slice(0, 8)) {
    query = query.ilike("search_text", `%${word}%`);
  }
  if (collection) query = query.eq("collection", collection);
  if (format) query = query.eq("format", format);
  if (origin) query = query.eq("origin", origin);
  if (language) query = query.contains("languages", [language]);
  if (topic) query = query.contains("tags", [topic]);
  const result = await query
    .order("published_at", { ascending: false }).order("code")
    .range((page - 1) * ARCHIVE_PAGE, page * ARCHIVE_PAGE - 1);
  if (result.error?.code === "PGRST103") return { records: [], count: 0 };
  return { records: read(cardSchema, result), count: result.count ?? 0 };
}

export const getFacets = cache(async () => {
  const none = { languages: [], topics: [], origins: [] };
  if (!supabase) return none;
  const { data, error } = await supabase.rpc("archive_facets");
  if (notSetUp(error)) return none;
  if (error) throw new Error(`Archive filters could not be loaded: ${error.message}`);
  return facetSchema.parse(data);
});

export const getRecord = cache(async (slug: string) => {
  if (!supabase) return null;
  const [record] = read(
    recordSchema,
    await supabase.from("archive_records").select(columns(recordSchema)).eq("status", "published").eq("slug", slug),
  );
  return record ?? null;
});

export async function getRecordFiles(record: string) {
  if (!supabase) return [];
  return read(
    fileSchema,
    await supabase.from("archive_files").select(columns(fileSchema)).eq("record_id", record).eq("is_public", true).order("sort_order"),
  );
}

/** Published records with these codes, in the same order. */
export async function getRecordsByCode(codes: string[]) {
  if (!supabase || codes.length === 0) return [];
  const found = read(
    cardSchema,
    await supabase.from("archive_records").select(columns(cardSchema)).eq("status", "published").in("code", codes),
  );
  return codes.flatMap((code) => found.find((record) => record.code === code) ?? []);
}

export const getExhibitions = cache(async () => {
  if (!supabase) return [];
  return read(
    exhibitionSchema,
    await supabase.from("archive_exhibitions").select(columns(exhibitionSchema)).eq("status", "published").order("sort_order").order("title"),
  );
});

export async function getRecordSlugs() {
  if (!supabase) return [];
  return read(z.object({ slug: z.string() }), await supabase.from("archive_records").select("slug").eq("status", "published").order("code"));
}

/** Where an approved file is kept, if the public may see it right now. */
export async function getPublicFilePath(id: string) {
  if (!live || !z.uuid().safeParse(id).success) return null;
  const { data } = await live.from("archive_files").select("id").eq("id", id).eq("is_public", true).maybeSingle();
  if (!data) return null;
  const file = await serviceClient().from("archive_files").select("storage_path").eq("id", id).single();
  return file.data ? (file.data.storage_path as string) : null;
}

/** The archive as the baobab shows it: by country on the leaves, by theme in the roots. */
export const getBaobabStories = cache(async () => {
  const countries: Record<string, BaobabItem[]> = {};
  const roots: BaobabItem[] = [];
  if (supabase) {
    const schema = z.object({ slug: z.string(), title: z.string(), summary: z.string(), collection: z.string(), origin_country: z.string().nullable() });
    const records = read(
      schema,
      await supabase.from("archive_records").select(columns(schema)).eq("status", "published").order("published_at", { ascending: false }).limit(300),
    );
    for (const { slug, title, summary, collection, origin_country } of records) {
      const item: BaobabItem = { title, text: summary, href: `/archive/${slug}`, status: "published" };
      if (origin_country && (countries[origin_country] ??= []).length < 3) countries[origin_country].push(item);
      if (["lugha", "ladha", "ngoma", "mizizi"].includes(collection) && roots.length < 3) roots.push(item);
    }
  }
  const topics: CultureTopic[] = roots.length > 0 ? [{ id: "stories", label: "Stories", items: roots }] : [];
  return { countries, topics };
});

export const citation = (record: Pick<ArchiveRecord, "citation" | "credit" | "title" | "code" | "record_date" | "slug">) =>
  record.citation ||
  `${record.credit}. "${record.title}"${record.record_date ? `, ${record.record_date}` : ""}. Pamoja Digital Cultural Archive, ${record.code}. ${new URL(`/archive/${record.slug}`, site.url).href}`;
