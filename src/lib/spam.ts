import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { serviceClient } from "./supabase/server";

/** Addresses are kept only as one-way codes, and the database forgets them after a day. */
const code = (value: string) => createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(value).digest("hex");

export type SpamCheck = "ok" | "robot" | "too_many";

export async function checkSpam(form: FormData, email: string): Promise<SpamCheck> {
  // People never see this field. Programs that fill in everything do.
  if (form.get("website")) return "robot";
  // Cloudflare names the real visitor. The other header can be made up by the sender.
  const sent = await headers();
  const ip = sent.get("cf-connecting-ip") || sent.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const supabase = serviceClient();
  for (const [key, max, period] of [
    [`ip:${ip}`, 6, "1 hour"],
    [`email:${email.toLowerCase()}`, 3, "1 day"],
    ["everyone", 100, "1 hour"],
  ] as const) {
    const { data, error } = await supabase.rpc("take_form_slot", { slot_key: code(key), max_attempts: max, period });
    if (error) throw error;
    if (!data) return "too_many";
  }
  return "ok";
}
