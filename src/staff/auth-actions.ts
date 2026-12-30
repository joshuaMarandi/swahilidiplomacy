"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { text } from "@/i18n";
import { site } from "@/lib/site";
import { hasDatabase, supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import { sessionClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; done?: boolean };

/** Only addresses inside the staff area, so a crafted link cannot send anyone elsewhere. */
const safeNext = (value: unknown) =>
  typeof value === "string" && /^\/staff(?:[/?][\w\-/?=&%.]*)?$/.test(value) ? value : "/staff";

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  if (!hasDatabase) return { error: text.auth.notReady };
  const supabase = await sessionClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? ""),
    password: String(form.get("password") ?? ""),
  });
  if (error) return { error: text.auth.wrong };
  redirect(`/staff/mfa?next=${encodeURIComponent(safeNext(form.get("next")))}`);
}

export async function requestReset(_: AuthState, form: FormData): Promise<AuthState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { error: text.validation.email };
  if (!hasDatabase) return { error: text.auth.notReady };
  // The link may be opened on another device, so it must not depend on this browser.
  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, flowType: "implicit" } });
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: new URL("/staff/welcome", site.url).href });
  return { done: true };
}

/** Takes the tokens from an invitation or reset link and stores the chosen password. */
export async function choosePassword(tokens: { access: string; refresh: string }, password: string): Promise<AuthState> {
  if (password.length < 12) return { error: text.auth.short };
  const supabase = await sessionClient();
  const session = await supabase.auth.setSession({ access_token: tokens.access, refresh_token: tokens.refresh });
  if (session.error) return { error: text.auth.badLink };
  const { error } = await supabase.auth.updateUser({ password });
  // Someone who already uses two-step sign-in must pass it first, then changes the password in their profile.
  if (error?.code === "insufficient_aal") redirect("/staff/mfa?next=/staff/profile");
  if (error) return { error: error.message };
  redirect("/staff/mfa");
}

export async function verifyCode(factorId: string, next: string, _: AuthState, form: FormData): Promise<AuthState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: text.auth.wrongCode };
  const supabase = await sessionClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: text.auth.wrongCode };
  redirect(safeNext(next));
}

/** Starts a new authenticator set-up, dropping any that was never finished. */
export async function startEnrolment(): Promise<{ id: string; qr: string; secret: string } | { error: string }> {
  const supabase = await sessionClient();
  const factors = await supabase.auth.mfa.listFactors();
  if (factors.error) return { error: factors.error.message };
  if (factors.data.totp.length > 0) return { error: text.auth.mfaText };
  for (const factor of factors.data.all) {
    if (factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: site.name });
  return error ? { error: error.message } : { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}
