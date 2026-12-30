import { z } from "zod";
import { text } from "@/i18n";
import type { Field, ModuleConfig } from "./modules";

export type Row = Record<string, unknown>;
export type FormValues = Record<string, string | number | boolean | string[]>;

const parts = (date: Date, timeZone: string) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(date).map(({ type, value }) => [type, value]),
  );

/** A moment as wall-clock time in a time zone: 2027-01-10T18:00. */
export function toLocal(iso: string, timeZone: string) {
  const p = parts(new Date(iso), timeZone);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** The moment at which a clock in that time zone shows the given time. */
export function fromLocal(local: string, timeZone: string) {
  const wanted = Date.parse(`${local}:00Z`);
  let guess = wanted;
  // Twice, because the first guess can fall on the other side of a clock change.
  for (let i = 0; i < 2; i++) guess += wanted - Date.parse(`${toLocal(new Date(guess).toISOString(), timeZone)}:00Z`);
  return new Date(guess).toISOString();
}

export const slugify = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 100)
    .replace(/^-+|-+$/g, "");

function fieldSchema({ type, required, max }: Field) {
  const v = text.validation;
  switch (type) {
    case "switch":
    case "confirm":
      return z.boolean();
    case "number":
      return z.coerce.number({ error: v.number }).int(v.number).min(0, v.number).max(100000, v.number);
    case "tags":
      return z.array(z.string().trim().min(1).max(100)).max(50);
    case "slug":
      return z.string().trim().min(1, v.required).max(100).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, v.slug);
    case "url":
      return z.string().trim().max(2000).refine((value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value), v.url);
    case "email":
      return z.email(v.email).max(254);
    case "datetime":
      return z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/, v.required);
    default: {
      const base = z.string().trim().max(max ?? 50000, v.tooLong);
      return required ? base.min(1, v.required) : base;
    }
  }
}

/** One set of rules for the form in the browser and the action on the server. */
export function formSchema(config: ModuleConfig) {
  const shape = Object.fromEntries(config.fields.map((field) => [field.name, fieldSchema(field)]));
  return z.object(shape).superRefine((values: Row, context) => {
    if (values.image_path && !values.image_alt) {
      context.addIssue({ code: "custom", path: ["image_alt"], message: text.validation.alt });
    }
    if (typeof values.starts_at === "string" && typeof values.ends_at === "string" && values.ends_at <= values.starts_at) {
      context.addIssue({ code: "custom", path: ["ends_at"], message: text.validation.end });
    }
  });
}

const defaults: FormValues = {
  time_zone: "America/Los_Angeles", state: "scheduled", kind: "page", is_active: true,
  consent_recording: "not_recorded", consent_display: "not_recorded", consent_reuse: "not_recorded",
  consent_translation: "not_recorded",
};

export function toForm(config: ModuleConfig, row: Row | null): FormValues {
  return Object.fromEntries(
    config.fields.map(({ name, type }) => {
      const value = row?.[name] ?? (row ? undefined : defaults[name]);
      if (type === "switch" || type === "confirm") return [name, Boolean(value)];
      if (type === "tags") return [name, (value as string[]) ?? []];
      if (type === "number") return [name, Number(value ?? 0)];
      if (type === "datetime") return [name, value ? toLocal(String(value), String(row!.time_zone)) : ""];
      return [name, value == null ? "" : String(value)];
    }),
  );
}

const keepsEmptyText = new Set([
  "summary", "body", "description", "role_title", "bio", "cultural_context", "transcript", "translation", "credit",
  "rights_statement", "access_statement", "permission_evidence", "community_authority", "reviewer_notes", "staff_notes",
]);

/** Form values as database columns. */
export function fromForm(config: ModuleConfig, values: Row, before: Row | null): Row {
  return Object.fromEntries(
    config.fields.map(({ name, type }) => {
      const value = values[name];
      // A confirmation keeps the time it was first given.
      if (type === "confirm") return [name, value ? (before?.[name] ?? new Date().toISOString()) : null];
      if (type === "datetime") return [name, fromLocal(String(value), String(values.time_zone))];
      if (value === "" && !keepsEmptyText.has(name)) return [name, null];
      return [name, value];
    }),
  );
}
