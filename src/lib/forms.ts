import { z } from "zod";

// Rules for the public forms, used by the server. Limits match the database.

const need = (max: number, message = "Please fill this in.") => z.string().trim().min(1, message).max(max, "This is too long.");
const optional = (max: number) =>
  z.string().trim().max(max, "This is too long.").nullish().transform((value) => value || null);
const ticked = z.literal("on").nullish().transform(Boolean);
const email = z.email("Enter a full email address, such as name@example.org.").max(254, "This is too long.");

export const interests = ["Programs and events", "Hosting or facilitating", "Archive", "Journal", "Design and communications"] as const;

export const joinSchema = z.object({
  name: need(160),
  email,
  organisation: optional(200),
  interests: z.array(z.enum(interests)),
  accessibility_needs: optional(1000),
  newsletter: ticked,
});

export const contactSchema = z.object({
  kind: z.enum(["contact", "partner"], "Choose one."),
  name: need(160),
  email,
  organisation: optional(200),
  message: need(5000),
  newsletter: ticked,
}).superRefine(({ kind, organisation }, context) => {
  if (kind === "partner" && !organisation) {
    context.addIssue({ code: "custom", path: ["organisation"], message: "Please name your group or organisation." });
  }
});

export const takedownSchema = z.object({
  name: need(160),
  email,
  about_item: need(500),
  message: need(5000),
});

export const contributionSchema = z.object({
  contact_name: need(160),
  contact_email: email,
  display_name: need(160),
  title: need(200),
  description: need(10000),
  language: need(100),
  translation: optional(10000),
  origin: optional(200),
  ownership: z.enum(["mine", "with_permission", "community", "unsure"], "Choose one."),
  ownership_note: optional(2000),
  allows_recording: ticked,
  allows_display: ticked,
  allows_reuse: ticked,
  allows_translation: ticked,
  access_preference: z.enum(["public", "ask_first"], "Choose one."),
  not_restricted: z.literal("on", "Please confirm this before sending."),
}).superRefine(({ ownership, ownership_note }, context) => {
  if (ownership !== "mine" && !ownership_note) {
    context.addIssue({ code: "custom", path: ["ownership_note"], message: "Please tell us who it belongs to and what they have agreed to." });
  }
});

export type FormState = { status: "idle" | "sent" | "error"; message?: string; fields?: Record<string, string>; values?: Record<string, string> };

/** Turns posted fields into plain values. Repeated names listed in `many` become lists. */
export function readForm(form: FormData, many: string[] = []) {
  const values: Record<string, unknown> = {};
  for (const [key, value] of form) if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  for (const key of many) values[key] = form.getAll(key);
  return values;
}

export const problems = (error: z.ZodError) =>
  Object.fromEntries(error.issues.map((issue) => [String(issue.path[0]), issue.message]).reverse());
