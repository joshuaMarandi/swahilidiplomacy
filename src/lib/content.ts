import "server-only";
import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import starter from "@/content/starter.json";

// Public content only. This client has no session, so Row Level Security
// limits it to published items whatever the query asks for.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (Boolean(url) !== Boolean(key)) {
  throw new Error("Set both NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or neither.");
}

export const supabase =
  url && key
    ? createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          fetch: (input, init) => fetch(input, { ...init, next: { revalidate: 300, tags: ["content"] } }),
        },
      })
    : null;

export const image = { image_path: z.string().nullable(), image_alt: z.string().nullable() };

export const programSchema = z.object({
  slug: z.string(),
  title: z.string(),
  swahili_title: z.string().nullable(),
  summary: z.string(),
  body: z.string(),
  is_featured: z.boolean(),
  ...image,
});

export const eventSchema = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  starts_at: z.string(),
  ends_at: z.string(),
  time_zone: z.string(),
  venue: z.string().nullable(),
  online_url: z.string().nullable(),
  accessibility_contact: z.string().nullable(),
  rsvp_url: z.string().nullable(),
  state: z.enum(["scheduled", "postponed", "cancelled"]),
  recap: z.string().nullable(),
  program: z.object({ slug: z.string(), title: z.string() }).nullable(),
  ...image,
});

export const pageSchema = z.object({
  slug: z.string(),
  kind: z.enum(["page", "policy"]),
  title: z.string(),
  summary: z.string(),
  body: z.string(),
});

export const personSchema = z.object({
  slug: z.string(),
  name: z.string(),
  role_title: z.string(),
  bio: z.string(),
  ...image,
});

export const partnerSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  website_url: z.string().nullable(),
  ...image,
});

const settingsSchema = z.object({
  contact_email: z.string().nullable(),
  instagram_url: z.string().nullable(),
  facebook_url: z.string().nullable(),
  linkedin_url: z.string().nullable(),
  youtube_url: z.string().nullable(),
});

export type Program = z.infer<typeof programSchema>;
export type ClubEvent = z.infer<typeof eventSchema>;
export type Page = z.infer<typeof pageSchema>;
export type Person = z.infer<typeof personSchema>;
export type Partner = z.infer<typeof partnerSchema>;

export const columns = (schema: z.ZodObject) => Object.keys(schema.shape).join(", ");

/** A new part of the site can go live before its migration has been run. That part is then empty, and the rest works. */
export function notSetUp(error: { message: string; code?: string } | null) {
  const missing = error?.code === "PGRST205" || error?.code === "PGRST202";
  if (missing) console.warn(`Run the newest files in supabase/migrations: ${error.message}`);
  return missing;
}

export function read<T>(schema: z.ZodType<T>, result: { data: unknown; error: { message: string; code?: string } | null }): T[] {
  if (notSetUp(result.error)) return [];
  if (result.error) throw new Error(`Content could not be loaded: ${result.error.message}`);
  return z.array(schema).parse(result.data);
}

export const getPrograms = cache(async (): Promise<Program[]> => {
  if (!supabase) {
    return starter.programs.map((program) => ({ ...program, image_path: null, image_alt: null }));
  }
  return read(
    programSchema,
    await supabase.from("programs").select(columns(programSchema)).eq("status", "published").order("sort_order").order("title"),
  );
});

export const getEvents = cache(async (): Promise<ClubEvent[]> => {
  if (!supabase) return [];
  const fields = columns(eventSchema).replace("program", "program:programs(slug, title)");
  return read(
    eventSchema,
    await supabase.from("events").select(fields).eq("status", "published").order("starts_at"),
  );
});

export const getPages = cache(async (): Promise<Page[]> => {
  if (!supabase) return z.array(pageSchema).parse(starter.pages);
  return read(
    pageSchema,
    await supabase.from("pages").select(columns(pageSchema)).eq("status", "published").order("sort_order").order("title"),
  );
});

export const getPeople = cache(async () => {
  if (!supabase) return [];
  return read(
    personSchema,
    await supabase.from("people").select(columns(personSchema)).eq("status", "published").order("sort_order").order("name"),
  );
});

export const getPartners = cache(async () => {
  if (!supabase) return [];
  return read(
    partnerSchema,
    await supabase.from("partners").select(columns(partnerSchema)).eq("status", "published").order("sort_order").order("name"),
  );
});

export const getSettings = cache(async () => {
  const empty = { contact_email: null, instagram_url: null, facebook_url: null, linkedin_url: null, youtube_url: null };
  if (!supabase) return empty;
  const [settings] = read(settingsSchema, await supabase.from("site_settings").select(columns(settingsSchema)));
  return settings ?? empty;
});

export const mediaUrl = (path: string) =>
  `${url}/storage/v1/object/public/public-media/${path.split("/").map(encodeURIComponent).join("/")}`;
