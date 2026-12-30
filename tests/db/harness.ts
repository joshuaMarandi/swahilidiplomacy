import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

export type StaffRole =
  | "archive_curator"
  | "journal_editor"
  | "events_editor"
  | "publishing_lead"
  | "administrator";

export const staffRoles: StaffRole[] = [
  "archive_curator",
  "journal_editor",
  "events_editor",
  "publishing_lead",
  "administrator",
];

export const userIds: Record<StaffRole | "no_role" | "deactivated", string> = {
  archive_curator: "00000000-0000-4000-8000-000000000001",
  journal_editor: "00000000-0000-4000-8000-000000000002",
  events_editor: "00000000-0000-4000-8000-000000000003",
  publishing_lead: "00000000-0000-4000-8000-000000000004",
  administrator: "00000000-0000-4000-8000-000000000005",
  no_role: "00000000-0000-4000-8000-000000000006",
  deactivated: "00000000-0000-4000-8000-000000000007",
};

// The parts of a Supabase database that the migrations build on. The default
// privileges matter: Supabase grants new public tables to everyone, so the
// migrations have to take that access away again.
const supabaseBase = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text, last_sign_in_at timestamptz);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select (auth.jwt() ->> 'sub')::uuid $$;

  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id), name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
`;

const root = process.cwd();

export async function createDatabase({ seed = false } = {}) {
  const db = await PGlite.create();
  await db.exec(supabaseBase);
  const dir = join(root, "supabase/migrations");
  for (const file of readdirSync(dir).sort()) {
    await db.exec(readFileSync(join(dir, file), "utf8"));
  }
  if (seed) await db.exec(readFileSync(join(root, "supabase/seed.sql"), "utf8"));

  for (const [name, id] of Object.entries(userIds)) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${name}@example.test`]);
  }
  for (const role of staffRoles) {
    await db.query("insert into public.staff_roles (user_id, role) values ($1, $2)", [userIds[role], role]);
  }
  await db.query("insert into public.staff_roles (user_id, role) values ($1, 'administrator')", [
    userIds.deactivated,
  ]);
  await db.query("update public.profiles set is_active = false where id = $1", [userIds.deactivated]);
  return db;
}

export type Actor = "anon" | keyof typeof userIds;

/** Runs work as the given person, then rolls everything back. */
export async function as<T>(
  db: PGlite,
  actor: Actor,
  work: (tx: Transaction) => Promise<T>,
  { mfa = true } = {},
): Promise<T> {
  let result!: T;
  await db.transaction(async (tx) => {
    if (actor === "anon") {
      await tx.exec("set local role anon");
    } else {
      const claims = JSON.stringify({ sub: userIds[actor], aal: mfa ? "aal2" : "aal1" });
      await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
      await tx.exec("set local role authenticated");
    }
    result = await work(tx);
    await tx.rollback();
  });
  return result;
}
