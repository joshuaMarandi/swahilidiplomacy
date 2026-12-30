"use server";

import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { text } from "@/i18n";
import { checkUpload, fileProblem, removeStored, reserveUpload, type UploadSlot } from "@/lib/archive-files";
import { cleanImage, sniff, imageTypes } from "@/lib/files";
import { site } from "@/lib/site";
import { hasServiceKey, serviceClient, sessionClient } from "@/lib/supabase/server";
import { allRows, EXPORT_LIMIT, getRow, type RawParams } from "./data";
import { explain } from "./errors";
import type { ModuleConfig } from "./modules";
import { getModule, getStaff } from "./session";
import { formSchema, fromForm, type Row } from "./values";

// Every action checks the person's role here, and the database checks it again.

type Failure = { ok: false; message: string; fields?: Record<string, string> };
export type Result<T = object> = ({ ok: true } & T) | Failure;

const fail = (message: string, fields?: Record<string, string>): Failure => ({ ok: false, message, fields });
const uuid = z.uuid();

/** Public pages pick up a change straight away. */
const refreshSite = () => updateTag("content");

function check(config: ModuleConfig, values: unknown) {
  const parsed = formSchema(config).safeParse(values);
  if (parsed.success) return { values: parsed.data as Row };
  const fields = Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
  return { failure: fail(text.errors.invalid, fields) };
}

export async function saveRecord(
  key: string, id: string | null, values: unknown, editedVersion: string | null,
): Promise<Result<{ id: string }>> {
  const found = await getModule(key);
  if (!found || found.config.source === "function" || !(id ? found.config.edit : found.config.create)) return fail(text.errors.denied);
  const { config } = found;
  const checked = check(config, values);
  if (checked.failure) return checked.failure;

  const supabase = await sessionClient();
  if (!id) {
    const { data, error } = await supabase.from(config.table).insert(fromForm(config, checked.values, null)).select("id").single();
    if (error) return fail(explain(error));
    refreshSite();
    return { ok: true, id: data.id };
  }
  const before = await getRow(config, id);
  if (!before) return fail(text.record.notFound);
  const { data, error } = await supabase
    .from(config.table)
    .update(fromForm(config, checked.values, before))
    .eq("id", id)
    .eq("updated_at", editedVersion ?? "")
    .select("id");
  if (error) return fail(explain(error));
  if (data.length === 0) return fail(text.errors.conflict);
  refreshSite();
  return { ok: true, id };
}

export async function deleteRecord(key: string, id: string): Promise<Result> {
  const found = await getModule(key);
  if (!found?.config.delete || !uuid.safeParse(id).success) return fail(text.errors.denied);
  const { config } = found;
  const supabase = await sessionClient();

  // Stored files go first: a file nobody can find any more must not be left behind.
  if (config.key === "records" || config.key === "contributions") {
    const column = config.key === "records" ? "record_id" : "contribution_id";
    const files = await supabase.from("archive_files").select("storage_path").eq(column, id);
    if (files.error) return fail(explain(files.error));
    if (files.data.length > 0) {
      if (!hasServiceKey) return fail(text.errors.noServiceKey);
      await removeStored(files.data.map(({ storage_path }) => storage_path));
    }
  }
  const { data, error } = await supabase.from(config.table).delete().eq("id", id).select("id");
  if (error) return fail(explain(error));
  if (data.length === 0) return fail(text.record.notFound);
  refreshSite();
  return { ok: true };
}

/** Publishes, unpublishes, or moves something along its review. */
export async function setStatus(key: string, id: string, status: string): Promise<Result> {
  const found = await getModule(key);
  const column = found?.config.statusField;
  if (!found || !column || !found.config.statuses?.includes(status)) return fail(text.errors.denied);
  const supabase = await sessionClient();
  const { data, error } = await supabase.from(found.config.table).update({ [column]: status }).eq("id", id).select("id");
  if (error) return fail(explain(error));
  if (data.length === 0) return fail(text.record.notFound);
  refreshSite();
  return { ok: true };
}

export async function createArchiveRecord(contribution: string): Promise<Result<{ id: string }>> {
  if (!(await getModule("records"))) return fail(text.errors.denied);
  const supabase = await sessionClient();
  const { data, error } = await supabase.rpc("create_record_from_contribution", { contribution });
  return error ? fail(explain(error)) : { ok: true, id: data as string };
}

export async function exportRows(key: string, params: RawParams): Promise<Result<{ rows: Row[]; partial: boolean }>> {
  const found = await getModule(key);
  if (!found) return fail(text.errors.denied);
  const rows = await allRows(found.config, params);
  // Only the columns on screen leave the server.
  const keys = found.config.columns.map((column) => column.key);
  return {
    ok: true,
    partial: rows.length >= EXPORT_LIMIT,
    rows: rows.map((row) => Object.fromEntries(keys.map((name) => [name, row[name]]))),
  };
}

export async function uploadImage(form: FormData): Promise<Result<{ path: string }>> {
  await getStaff();
  const file = form.get("file");
  if (!(file instanceof File)) return fail(text.errors.imageType);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageTypes.includes(sniff(bytes) ?? "")) return fail(text.errors.imageType);
  const clean = await cleanImage(bytes, 2000).catch(() => null);
  if (!clean) return fail(text.errors.imageType);
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.webp`;
  const supabase = await sessionClient();
  const { error } = await supabase.storage.from("public-media").upload(path, clean, { contentType: "image/webp" });
  if (error) {
    console.error("Image upload failed:", error.message);
    return fail(text.errors.denied);
  }
  return { ok: true, path };
}

// Archive files

const fileRequest = z.object({ name: z.string().min(1).max(500), type: z.string().max(100), size: z.number() });

export async function startFileUpload(record: string, file: unknown, kind: string): Promise<Result<{ slot: UploadSlot }>> {
  const found = await getModule("records");
  const parsed = fileRequest.safeParse(file);
  if (!found || !parsed.success || (kind !== "media" && kind !== "consent")) return fail(text.errors.denied);
  if (!hasServiceKey) return fail(text.errors.noServiceKey);
  if (!(await getRow(found.config, record))) return fail(text.record.notFound);
  const problem = fileProblem(parsed.data);
  if (problem) return fail(text.errors[problem]);
  return { ok: true, slot: await reserveUpload(parsed.data, { record_id: record }, kind) };
}

/** The file, if this person may see it. */
async function ownFile(id: string) {
  if (!(await getModule("records")) || !uuid.safeParse(id).success) return null;
  const supabase = await sessionClient();
  const { data } = await supabase.from("archive_files").select("storage_path").eq("id", id).maybeSingle();
  return data;
}

export async function finishFileUpload(id: string): Promise<Result> {
  if (!(await ownFile(id))) return fail(text.errors.denied);
  const problem = await checkUpload(id);
  return problem ? fail(text.errors[problem]) : { ok: true };
}

export async function showFile(id: string, visible: boolean, altText: string, caption: string): Promise<Result> {
  if (!(await ownFile(id))) return fail(text.errors.denied);
  const supabase = await sessionClient();
  const { error } = await supabase
    .from("archive_files")
    .update(visible
      ? { is_public: true, alt_text: altText.trim().slice(0, 500) || null, caption: caption.trim().slice(0, 500) || null }
      : { is_public: false })
    .eq("id", id);
  if (error) return fail(explain(error));
  refreshSite();
  return { ok: true };
}

export async function deleteFile(id: string): Promise<Result> {
  const file = await ownFile(id);
  if (!file) return fail(text.errors.denied);
  if (!hasServiceKey) return fail(text.errors.noServiceKey);
  await removeStored([file.storage_path]);
  const supabase = await sessionClient();
  const { error } = await supabase.from("archive_files").delete().eq("id", id);
  if (error) return fail(explain(error));
  refreshSite();
  return { ok: true };
}

// Accounts

export async function saveUser(id: string | null, values: unknown): Promise<Result<{ id: string }>> {
  const found = await getModule("users");
  if (!found) return fail(text.errors.denied);
  const checked = check(found.config, values);
  if (checked.failure) return checked.failure;
  const user = checked.values as { display_name: string; email: string; roles: string[]; is_active: boolean };

  let person = id;
  if (!person) {
    if (!hasServiceKey) return fail(text.errors.noServiceKey);
    const { data, error } = await serviceClient().auth.admin.inviteUserByEmail(user.email, {
      redirectTo: new URL("/staff/welcome", site.url).href,
    });
    if (error) return fail(error.code === "email_exists" ? text.errors.userExists : explain(error), { email: error.message });
    person = data.user.id;
  }
  const supabase = await sessionClient();
  const { error } = await supabase.rpc("save_staff", {
    person, new_name: user.display_name, new_active: user.is_active, new_roles: user.roles,
  });
  return error ? fail(explain(error)) : { ok: true, id: person };
}

/** For someone who lost their phone: they set up a new authenticator at the next sign-in. */
export async function resetTwoStep(id: string): Promise<Result> {
  const found = await getModule("users");
  if (!found || id === found.staff.id || !uuid.safeParse(id).success) return fail(text.errors.denied);
  if (!hasServiceKey) return fail(text.errors.noServiceKey);
  const { mfa } = serviceClient().auth.admin;
  const { data, error } = await mfa.listFactors({ userId: id });
  if (error) return fail(explain(error));
  for (const factor of data.factors) {
    const removed = await mfa.deleteFactor({ userId: id, id: factor.id });
    if (removed.error) return fail(explain(removed.error));
  }
  return { ok: true };
}

export async function saveProfile(name: string, password: string): Promise<Result> {
  const staff = await getStaff();
  const supabase = await sessionClient();
  const { error } = await supabase.from("profiles").update({ display_name: name.trim().slice(0, 120) }).eq("id", staff.id);
  if (error) return fail(explain(error));
  if (password) {
    if (password.length < 12) return fail(text.auth.short);
    const change = await supabase.auth.updateUser({ password });
    if (change.error) return fail(change.error.message);
  }
  return { ok: true };
}

const optionalUrl = z.string().trim().max(2000).refine((v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v), text.validation.url);
const settingsSchema = z.object({
  contact_email: z.union([z.literal(""), z.email(text.validation.email)]),
  instagram_url: optionalUrl,
  facebook_url: optionalUrl,
  linkedin_url: optionalUrl,
  youtube_url: optionalUrl,
});

export async function saveSettings(values: unknown): Promise<Result> {
  const staff = await getStaff();
  if (!staff.roles.some((role) => role === "publishing_lead" || role === "administrator")) return fail(text.errors.denied);
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) {
    return fail(text.errors.invalid, Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  }
  const supabase = await sessionClient();
  const { data, error } = await supabase
    .from("site_settings")
    .update(Object.fromEntries(Object.entries(parsed.data).map(([k, v]) => [k, v || null])))
    .eq("id", true)
    .select("id");
  if (error) return fail(explain(error));
  if (data.length === 0) return fail(text.errors.denied);
  refreshSite();
  return { ok: true };
}

export async function signOut() {
  const supabase = await sessionClient();
  await supabase.auth.signOut({ scope: "local" });
  // Also covers a session the server no longer knows.
  const store = await cookies();
  for (const { name } of store.getAll()) if (name.startsWith("sb-")) store.delete(name);
  redirect("/staff/login");
}
