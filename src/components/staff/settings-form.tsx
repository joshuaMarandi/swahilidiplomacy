"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { text } from "@/i18n";
import { saveProfile, saveSettings } from "@/staff/actions";
import { FormField } from "./form-field";

export function SettingsForm({ settings }: { settings: Record<string, string | null> }) {
  const [values, setValues] = useState(() => Object.fromEntries(Object.entries(settings).map(([key, value]) => [key, value ?? ""])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, start] = useTransition();
  return (
    <form
      noValidate
      className="mx-auto max-w-2xl space-y-5 rounded-lg border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await saveSettings(values);
          setErrors(result.ok ? {} : (result.fields ?? {}));
          if (result.ok) toast.success(text.toast.saved);
          else toast.error(result.message);
        });
      }}
    >
      {Object.keys(values).map((name) => (
        <FormField
          key={name}
          module="settings"
          field={{ name, type: name === "contact_email" ? "email" : "url" }}
          value={values[name]}
          error={errors[name]}
          programs={[]}
          imageBase=""
          onChange={(value) => setValues((now) => ({ ...now, [name]: String(value) }))}
        />
      ))}
      <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? text.actions.saving : text.actions.save}</Button></div>
    </form>
  );
}

export function ProfileForm({ name, email, roles }: { name: string; email: string; roles: string }) {
  const [busy, start] = useTransition();
  const input = "h-11 w-full rounded-md border border-input bg-card px-3 text-base";
  return (
    <form
      className="mx-auto max-w-2xl space-y-5 rounded-lg border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const element = event.currentTarget;
        const form = new FormData(element);
        start(async () => {
          const result = await saveProfile(String(form.get("name")), String(form.get("password")));
          if (!result.ok) return void toast.error(result.message);
          (element.elements.namedItem("password") as HTMLInputElement).value = "";
          toast.success(text.toast.saved);
        });
      }}
    >
      <dl className="grid gap-1 sm:grid-cols-[8rem_1fr] sm:gap-y-3">
        <dt className="text-muted-foreground">{text.auth.email}</dt><dd className="break-all">{email}</dd>
        <dt className="text-muted-foreground">{text.profile.role}</dt><dd>{roles}</dd>
      </dl>
      <div className="space-y-1.5">
        <label htmlFor="profile-name" className="text-sm font-medium">{text.fields.display_name}</label>
        <input id="profile-name" name="name" required maxLength={120} defaultValue={name} autoComplete="name" className={input} aria-describedby="profile-name-help" />
        <p id="profile-name-help" className="text-sm text-muted-foreground">{text.profile.nameHelp}</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="profile-password" className="text-sm font-medium">{text.auth.newPassword}</label>
        <input id="profile-password" name="password" type="password" minLength={12} autoComplete="new-password" className={input} aria-describedby="profile-password-help" />
        <p id="profile-password-help" className="text-sm text-muted-foreground">{text.profile.passwordHelp}</p>
      </div>
      <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? text.actions.saving : text.actions.save}</Button></div>
    </form>
  );
}
