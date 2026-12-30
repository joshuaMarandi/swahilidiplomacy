"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";

type FieldProps = {
  name: string;
  label: string;
  state: FormState;
  required?: boolean;
  help?: string;
  type?: "text" | "email" | "textarea" | "select" | "file";
  options?: { value: string; label: string }[];
  defaultValue?: string;
} & Pick<React.ComponentProps<"input">, "autoComplete" | "maxLength" | "accept" | "multiple">;

export function Field({ name, label, state, required, help, type = "text", options, defaultValue, ...input }: FieldProps) {
  const error = state.fields?.[name];
  const common = {
    id: name,
    name,
    required,
    defaultValue: type === "file" ? undefined : (state.values?.[name] ?? defaultValue),
    "aria-invalid": Boolean(error),
    "aria-describedby": [help && `${name}-help`, error && `${name}-error`].filter(Boolean).join(" ") || undefined,
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name} className="text-base">
        {label} <span className="font-normal text-muted-foreground">({required ? "required" : "optional"})</span>
      </Label>
      {type === "textarea" ? (
        <Textarea {...common} className="min-h-32" maxLength={input.maxLength} />
      ) : type === "select" ? (
        <NativeSelect {...common} key={String(common.defaultValue)}>
          <NativeSelectOption value="">Choose</NativeSelectOption>
          {options!.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
        </NativeSelect>
      ) : (
        <Input {...common} {...input} type={type} className={type === "file" ? "py-2" : undefined} />
      )}
      {help && <p id={`${name}-help`} className="text-base text-muted-foreground">{help}</p>}
      {error && <p id={`${name}-error`} className="font-medium text-destructive">{error}</p>}
    </div>
  );
}

export function Tick({ name, value, label, state, required }: { name: string; value?: string; label: string; state: FormState; required?: boolean }) {
  const id = value ? `${name}-${value.replace(/\W+/g, "-")}` : name;
  const error = state.fields?.[name];
  return (
    <div>
      <div className="flex items-start gap-3">
        <Checkbox id={id} name={name} value={value} required={required} className="mt-3" aria-invalid={Boolean(error)} aria-describedby={error && `${id}-error`} />
        <Label htmlFor={id} className="block py-2.5 text-base font-normal leading-snug">
          {label}{required && <span className="text-muted-foreground"> (required)</span>}
        </Label>
      </div>
      {error && <p id={`${id}-error`} className="font-medium text-destructive">{error}</p>}
    </div>
  );
}

/** Says what happened, and moves to it so it is not missed. */
export function Outcome({ state, thanks }: { state: FormState; thanks: string }) {
  if (state.status === "idle") return null;
  const sent = state.status === "sent";
  return (
    <div
      ref={(element) => element?.focus()}
      tabIndex={-1}
      role={sent ? "status" : "alert"}
      className={sent ? "text-center outline-none" : "rounded-md border-2 border-destructive px-4 py-3 outline-none"}
    >
      {sent ? <><h3 className="text-2xl">Thank you</h3><p className="mt-3">{thanks}</p></> : <p>{state.message}</p>}
    </div>
  );
}

/** Hidden from people. See src/lib/spam.ts. */
export const Trap = () => (
  <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
    <label>Leave this empty <input name="website" tabIndex={-1} autoComplete="off" /></label>
  </div>
);

export const Notice = ({ children }: { children?: React.ReactNode }) => (
  <p className="border-t pt-5 text-base text-muted-foreground">
    We use what you send only to answer you{children}. Only the student team can read it, and we never publish a list of members.
    Please do not send identity documents or health records. Read more about{" "}
    <Link href="/policies/privacy" className="underline underline-offset-4">privacy</Link>.
  </p>
);

export const Send = ({ busy, children }: { busy: boolean; children: string }) => (
  <Button type="submit" disabled={busy} className="w-full sm:w-auto">{busy ? "Sending..." : children}</Button>
);
