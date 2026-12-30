"use client";

import { useActionState, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { text } from "@/i18n";
import { signOut } from "@/staff/actions";
import { clearDrafts } from "./record-form";
import { choosePassword, requestReset, signIn, startEnrolment, verifyCode } from "@/staff/auth-actions";

const Problem = ({ children }: { children?: string }) =>
  children ? <p role="alert" className="font-medium text-destructive">{children}</p> : null;

function Field({ label, ...input }: { label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={input.name}>{label}</Label>
      <Input id={input.name} required {...input} />
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, busy] = useActionState(signIn, {});
  const [reset, sendReset, sending] = useActionState(requestReset, {});
  const [forgot, setForgot] = useState(false);
  if (forgot) {
    return (
      <form action={sendReset} className="space-y-4">
        <h1 className="text-2xl">{text.auth.forgotTitle}</h1>
        {reset.done ? <p role="status">{text.auth.forgotSent}</p> : (
          <>
            <Field label={text.auth.email} name="email" type="email" autoComplete="username" />
            <Problem>{reset.error}</Problem>
            <Button type="submit" className="w-full" disabled={sending}>{sending ? text.actions.working : text.auth.sendLink}</Button>
          </>
        )}
        <Button type="button" variant="link" className="px-0 sm:px-0" onClick={() => setForgot(false)}>{text.actions.back}</Button>
      </form>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <h1 className="text-2xl">{text.auth.signIn}</h1>
      <p>{text.auth.signInText}</p>
      <input type="hidden" name="next" value={next} />
      <Field label={text.auth.email} name="email" type="email" autoComplete="username" />
      <Field label={text.auth.password} name="password" type="password" autoComplete="current-password" />
      <Problem>{state.error}</Problem>
      <Button type="submit" className="w-full" disabled={busy}>{busy ? text.actions.working : text.auth.signIn}</Button>
      <Button type="button" variant="link" className="px-0 sm:px-0" onClick={() => setForgot(true)}>{text.auth.forgot}</Button>
    </form>
  );
}

function CodeForm({ factorId, next }: { factorId: string; next: string }) {
  const [state, action, busy] = useActionState(verifyCode.bind(null, factorId, next), {});
  return (
    <form action={action} className="space-y-4">
      <Field label={text.auth.code} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} autoFocus />
      <Problem>{state.error}</Problem>
      <Button type="submit" className="w-full" disabled={busy}>{busy ? text.actions.working : text.actions.continue}</Button>
    </form>
  );
}

export function TwoStep({ factorId, next }: { factorId: string | null; next: string }) {
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl">{text.auth.mfaTitle}</h1>
      <p>{factorId ? text.auth.mfaText : setup ? text.auth.enrolScan : text.auth.enrolText}</p>
      {factorId && <CodeForm factorId={factorId} next={next} />}
      {!factorId && !setup && (
        <Button
          className="w-full"
          disabled={busy}
          onClick={() => start(async () => {
            const result = await startEnrolment();
            if ("error" in result) setError(result.error);
            else setSetup(result);
          })}
        >
          {busy ? text.actions.working : text.actions.continue}
        </Button>
      )}
      {setup && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture made on the spot */}
          <img src={setup.qr} alt={text.auth.qr} className="mx-auto size-48 rounded-md bg-white p-2" />
          <p className="text-sm">{text.auth.enrolKey} <code className="block break-all font-mono">{setup.secret}</code></p>
          <CodeForm factorId={setup.id} next={next} />
        </>
      )}
      <Problem>{error}</Problem>
      <Button variant="link" className="px-0 sm:px-0" onClick={() => { clearDrafts(); void signOut(); }}>{text.actions.signOut}</Button>
    </div>
  );
}

/** Opened from an invitation or reset email. The link carries its keys after the #, which never reaches a server log. */
export function WelcomeForm() {
  const hash = useSyncExternalStore(() => () => {}, () => window.location.hash, () => null);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  if (hash === null) return <p role="status">{text.actions.working}</p>;
  const link = new URLSearchParams(hash.slice(1));
  const [access, refresh] = [link.get("access_token"), link.get("refresh_token")];
  if (!access || !refresh) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl">{text.auth.welcome}</h1>
        <Problem>{text.auth.badLink}</Problem>
        <Button asChild><Link href="/staff/login">{text.auth.signIn}</Link></Button>
      </div>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const password = String(new FormData(event.currentTarget).get("password"));
        start(async () => {
          const result = await choosePassword({ access, refresh }, password);
          setError(result?.error);
        });
      }}
    >
      <h1 className="text-2xl">{text.auth.welcome}</h1>
      <p>{text.auth.welcomeText}</p>
      <Field label={text.auth.newPassword} name="password" type="password" autoComplete="new-password" minLength={12} />
      <Problem>{error}</Problem>
      <Button type="submit" className="w-full" disabled={busy}>{busy ? text.actions.working : text.actions.continue}</Button>
    </form>
  );
}
