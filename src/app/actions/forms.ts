"use server";

import type { z } from "zod";
import { checkUpload, fileProblem, reserveUpload, type FileRequest, type UploadSlot } from "@/lib/archive-files";
import { sendEmail } from "@/lib/email";
import {
  contactSchema, contributionSchema, joinSchema, problems, readForm, takedownSchema, type FormState,
} from "@/lib/forms";
import { checkSpam } from "@/lib/spam";
import { hasServiceKey, serviceClient } from "@/lib/supabase/server";

const closed: FormState = { status: "error", message: "This form is not open yet. Please use the contact page to reach the student team." };
const failed: FormState = { status: "error", message: "We could not send this. Nothing was saved. Please try again in a few minutes." };
const tooMany: FormState = { status: "error", message: "We have received several messages from you already. Please try again tomorrow." };
const check: Pick<FormState, "status" | "message"> = { status: "error", message: "Please check the marked fields." };

/** What the person typed, so nothing is lost when something needs correcting. */
const typed = (form: FormData) => readForm(form) as Record<string, string>;

const mail = {
  join: ["You asked to join Swahili Diplomacy Club", "Thank you for wanting to join. The student team reads every message and will write back to you."],
  contact: ["We received your message", "Thank you for writing to us. The student team reads every message and will write back to you."],
  partner: ["We received your partnership message", "Thank you for your interest in working with us. The student team will write back to you."],
  takedown: ["We received your request", "Thank you for telling us. The student team will look into it and write back to you. Where a request raises a serious concern, we aim to hide the material while we review it."],
} as const;
const notYou = "If you did not send this, you can ignore this email.";

async function submit(kind: keyof typeof mail | null, schema: z.ZodType<Record<string, unknown>>, form: FormData): Promise<FormState> {
  if (!hasServiceKey) return { ...closed, values: typed(form) };
  const parsed = schema.safeParse(readForm(form, ["interests"]));
  if (!parsed.success) return { ...check, fields: problems(parsed.error), values: typed(form) };
  const values = parsed.data;
  const type = kind ?? (values.kind as "contact" | "partner");
  try {
    const spam = await checkSpam(form, String(values.email));
    if (spam === "robot") return { status: "sent" };
    if (spam === "too_many") return { ...tooMany, values: typed(form) };
    const supabase = serviceClient();
    const { data, error } = await supabase.from("submissions").insert({ ...values, kind: type }).select("id").single();
    if (error) throw error;
    const [subject, text] = mail[type];
    if (await sendEmail(String(values.email), subject, [text, notYou])) {
      await supabase.from("submissions").update({ confirmation_sent_at: new Date().toISOString() }).eq("id", data.id);
    }
    return { status: "sent" };
  } catch (error) {
    console.error("Form was not saved:", error instanceof Error ? error.message : JSON.stringify(error));
    return { ...failed, values: typed(form) };
  }
}

export async function join(_: FormState, form: FormData) {
  return submit("join", joinSchema, form);
}
export async function contact(_: FormState, form: FormData) {
  return submit(null, contactSchema, form);
}
export async function requestTakedown(_: FormState, form: FormData) {
  return submit("takedown", takedownSchema, form);
}

const MAX_FILES = 5;
const fileMessages = {
  fileType: "This type of file is not accepted.",
  fileSize: "This file is larger than 25 MB.",
  fileUnsafe: "This file did not pass our safety check.",
  noScanner: "We can only take images here at the moment. We will arrange sound, video and documents with you by email.",
};

export type ContributeState = FormState & { slots?: UploadSlot[] };

/** Saves the contribution, then hands out one upload address per file. */
export async function contribute(form: FormData, files: FileRequest[]): Promise<ContributeState> {
  if (!hasServiceKey) return closed;
  const parsed = contributionSchema.safeParse(readForm(form));
  const fields = parsed.success ? {} : problems(parsed.error);
  if (!Array.isArray(files) || files.length > MAX_FILES) fields.files = `Please choose up to ${MAX_FILES} files.`;
  for (const file of Array.isArray(files) ? files : []) {
    const problem = fileProblem(file);
    if (problem) fields.files = `${String(file.name).slice(0, 80)}: ${fileMessages[problem]}`;
  }
  if (!parsed.success || fields.files) return { ...check, fields };
  const values: Partial<typeof parsed.data> = { ...parsed.data };
  // Only a condition for sending; there is nothing to store.
  delete values.not_restricted;
  const email = parsed.data.contact_email;
  try {
    const spam = await checkSpam(form, email);
    if (spam === "robot") return { status: "sent" };
    if (spam === "too_many") return tooMany;
    const supabase = serviceClient();
    const { data, error } = await supabase.from("contributions").insert(values).select("id").single();
    if (error) throw error;
    const slots = await Promise.all(files.map((file) => reserveUpload(file, { contribution_id: data.id }, "media")));
    if (await sendEmail(email, "We received your contribution", [
      "Thank you for offering something to the Pamoja Digital Cultural Archive.",
      "Nothing is published yet. The team first reviews rights and context, and will write to you before anything appears on the website. You can withdraw at any time.",
      notYou,
    ])) {
      await supabase.from("contributions").update({ confirmation_sent_at: new Date().toISOString() }).eq("id", data.id);
    }
    return { status: "sent", slots };
  } catch (error) {
    console.error("Contribution was not saved:", error instanceof Error ? error.message : JSON.stringify(error));
    return failed;
  }
}

/** Runs the safety checks on an uploaded file. Says what went wrong, if anything. */
export async function finishContributionFile(id: string): Promise<string | null> {
  if (!hasServiceKey || !/^[0-9a-f-]{36}$/.test(id)) return failed.message!;
  try {
    const problem = await checkUpload(id);
    return problem && fileMessages[problem];
  } catch (error) {
    console.error("File was not checked:", error instanceof Error ? error.message : JSON.stringify(error));
    return "We could not check this file.";
  }
}
