"use client";

import { useId, useState, useTransition } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { fieldHelp, fieldLabel, optionLabel, text } from "@/i18n";
import { shrinkImage } from "@/lib/upload-client";
import { uploadImage } from "@/staff/actions";
import { countryNames, timeZones, type Field } from "@/staff/modules";
import type { FormValues } from "@/staff/values";

type Value = FormValues[string];
type Props = {
  module: string;
  field: Field;
  value: Value;
  error?: string;
  programs: { value: string; label: string }[];
  imageBase: string;
  onChange: (value: Value) => void;
};

function TagsInput({ value, onChange, ...input }: { value: string[]; onChange: (value: string[]) => void } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const tag = draft.trim();
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setDraft("");
  };
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((tag) => (
            <li key={tag} className="flex items-center rounded-full border bg-card pl-3 text-sm">
              {tag}
              <button
                type="button"
                aria-label={text.form.removeTag(tag)}
                className="flex size-9 items-center justify-center rounded-full hover:bg-accent"
                onClick={() => onChange(value.filter((other) => other !== tag))}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Input
        {...input}
        value={draft}
        placeholder={text.form.addTag}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          add();
        }}
      />
    </div>
  );
}

function ImageInput({ value, onChange, imageBase, id }: { value: string; onChange: (value: string) => void; imageBase: string; id: string }) {
  const [busy, start] = useTransition();
  const choose = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      try {
        const form = new FormData();
        form.set("file", await shrinkImage(file));
        const result = await uploadImage(form);
        if (result.ok) onChange(result.path);
        else toast.error(result.message);
      } catch {
        toast.error(text.toast.failed);
      }
    });
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      {value && (
        // eslint-disable-next-line @next/next/no-img-element -- a preview of the file just chosen
        <img src={`${imageBase}${value}`} alt="" className="h-24 rounded-md border" />
      )}
      <Button asChild variant="outline" className="cursor-pointer focus-within:outline-3">
        <label htmlFor={id}>
          {busy ? text.actions.uploading : value ? text.form.changeImage : text.form.chooseImage}
          <input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(event) => choose(event.target.files?.[0])} />
        </label>
      </Button>
      {value && <Button type="button" variant="ghost" onClick={() => onChange("")}>{text.actions.remove}</Button>}
    </div>
  );
}

export function FormField({ module, field, value, error, programs, imageBase, onChange }: Props) {
  const id = useId();
  const { name, type, options, required } = field;
  const help = fieldHelp(module, name);
  const common = {
    id,
    name,
    "aria-invalid": Boolean(error),
    "aria-describedby": [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
  };
  const label = fieldLabel(name);
  const set = (event: { target: { value: string } }) => onChange(event.target.value);
  const notes = (
    <>
      {help && <p id={`${id}-help`} className="text-sm text-muted-foreground">{help}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">{error}</p>}
    </>
  );

  if (type === "switch" || type === "confirm") {
    return (
      <div className="space-y-1">
        <div className="flex min-h-11 items-center gap-3">
          <Checkbox {...common} checked={Boolean(value)} onCheckedChange={(checked) => onChange(checked === true)} />
          <Label htmlFor={id} className="py-3 leading-snug">{label}</Label>
        </div>
        {notes}
      </div>
    );
  }
  if (type === "tags" && Array.isArray(options)) {
    const chosen = value as string[];
    return (
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">{label}</legend>
        {options.map((option: string) => (
          <div key={option} className="flex min-h-11 items-center gap-3">
            <Checkbox
              id={`${id}-${option}`}
              checked={chosen.includes(option)}
              onCheckedChange={(checked) => onChange(checked === true ? [...chosen, option] : chosen.filter((other) => other !== option))}
            />
            <Label htmlFor={`${id}-${option}`} className="py-3">{optionLabel(option)}</Label>
          </div>
        ))}
        {notes}
      </fieldset>
    );
  }

  const control = () => {
    switch (type) {
      case "textarea":
        return <Textarea {...common} value={String(value)} onChange={set} />;
      case "markdown":
        return <Textarea {...common} value={String(value)} onChange={set} className="min-h-48" />;
      case "tags":
        return <TagsInput {...common} value={value as string[]} onChange={onChange} />;
      case "image":
        return <ImageInput id={id} value={String(value)} onChange={onChange} imageBase={imageBase} />;
      case "select": {
        const choices =
          options === "programs" ? programs
          : options === "countries" ? Object.entries(countryNames).map(([key, country]) => ({ value: key, label: country }))
          : options === "time_zones" ? [...new Set([...timeZones, String(value)])].filter(Boolean).map((zone) => ({ value: zone, label: zone.replaceAll("_", " ") }))
          : (options as readonly string[]).map((option) => ({ value: option, label: optionLabel(option) }));
        return (
          <NativeSelect {...common} value={String(value)} onChange={set}>
            {(!required || value === "") && <NativeSelectOption value="">{required ? text.form.choose : text.table.none}</NativeSelectOption>}
            {choices.map((choice) => <NativeSelectOption key={choice.value} value={choice.value}>{choice.label}</NativeSelectOption>)}
          </NativeSelect>
        );
      }
      default: {
        const kind = { datetime: "datetime-local", number: "number", url: "url", email: "email" }[type as string] ?? "text";
        return <Input {...common} type={kind} value={String(value)} onChange={set} />;
      }
    }
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required && <span className="font-normal text-muted-foreground">({text.validation.required_mark})</span>}
      </Label>
      {control()}
      {notes}
    </div>
  );
}
