"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { moduleText, text } from "@/i18n";
import { saveRecord, saveUser } from "@/staff/actions";
import { modules, type ModuleConfig, type ModuleKey } from "@/staff/modules";
import { formSchema, slugify, toForm, type FormValues, type Row } from "@/staff/values";
import { FormField } from "./form-field";
import { FormSkeleton } from "./skeletons";
import { RecordTitle, useInDialog } from "./route-dialog";

const DRAFT = "staff-draft:";

/** Private notes, consent details and accounts are never kept on the device. */
function draftable(config: ModuleConfig) {
  if (config.key === "users") return [];
  const cut = config.fields.findIndex(({ group }) => group === "private");
  return config.fields.slice(0, cut < 0 ? undefined : cut).map(({ name }) => name).filter((name) => name !== "staff_notes");
}

function readDraft(key: string, version: string | null): FormValues | null {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? "null");
    return draft?.version === version ? draft.values : null;
  } catch {
    return null;
  }
}

export function clearDrafts() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(DRAFT)) localStorage.removeItem(key);
}

type Props = {
  moduleKey: string;
  row: Row | null;
  programs: { value: string; label: string }[];
  imageBase: string;
  onCancel: () => void;
  onSaved: (id: string) => void;
};

export function RecordForm({ moduleKey, row, programs, imageBase, onCancel, onSaved }: Props) {
  const config = modules[moduleKey as ModuleKey] as ModuleConfig;
  const id = row ? String(row.id) : null;
  const version = row ? String(row.updated_at) : null;
  const draftKey = `${DRAFT}${config.key}:${id ?? "new"}`;
  const saved = useMemo(() => toForm(config, row), [config, row]);
  // This form only ever opens in the browser, so the draft can be read at once.
  const [draft] = useState(() => (typeof window === "undefined" ? null : readDraft(draftKey, version)));
  const [showDraftNote, setShowDraftNote] = useState(Boolean(draft));

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema(config)) as never,
    defaultValues: saved,
    values: draft && showDraftNote ? { ...saved, ...draft } : undefined,
    resetOptions: { keepDefaultValues: true },
  });
  const { control, handleSubmit, setError, setValue, reset, subscribe, formState } = form;

  useEffect(
    () =>
      subscribe({
        formState: { values: true, isDirty: true },
        callback: ({ values, isDirty }) => {
          const names = draftable(config);
          if (!isDirty || names.length === 0) return;
          const kept = Object.fromEntries(names.map((name) => [name, values[name]]));
          localStorage.setItem(draftKey, JSON.stringify({ version, values: kept }));
        },
      }),
    [subscribe, config, draftKey, version],
  );

  const submit = handleSubmit(async (values) => {
    try {
      const result = config.key === "users" ? await saveUser(id, values) : await saveRecord(config.key, id, values, version);
      if (!result.ok) {
        for (const [name, message] of Object.entries(result.fields ?? {})) setError(name, { message });
        toast.error(result.message);
        return;
      }
      localStorage.removeItem(draftKey);
      toast.success(id ? text.toast.saved : config.key === "users" ? text.toast.invited : text.toast.created);
      onSaved(result.id);
    } catch {
      toast.error(text.toast.failed);
    }
  }, () => toast.error(text.errors.invalid));

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {showDraftNote && (
          <p role="status" className="mb-4 flex flex-wrap items-center gap-x-3 rounded-md border bg-card px-4 py-1">
            {text.record.draftKept}
            <Button
              type="button"
              variant="link"
              className="px-0 sm:px-0"
              onClick={() => {
                localStorage.removeItem(draftKey);
                setShowDraftNote(false);
                reset(saved);
              }}
            >
              {text.record.discardDraft}
            </Button>
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          {config.fields.map((field) => {
            // An address belongs to the account and cannot be edited here.
            if (config.key === "users" && id && field.name === "email") return null;
            return (
              <div key={field.name} className="contents">
                {field.group && (
                  <h2 className="border-t pt-5 text-base sm:col-span-2">
                    {text.formGroups[field.group as keyof typeof text.formGroups]}
                  </h2>
                )}
                <div className={field.half ? undefined : "sm:col-span-2"}>
                  <Controller
                    control={control}
                    name={field.name}
                    render={({ field: input, fieldState }) => (
                      <FormField
                        module={config.key}
                        field={field}
                        value={input.value}
                        error={fieldState.error?.message}
                        programs={programs}
                        imageBase={imageBase}
                        onChange={(value) => {
                          input.onChange(value);
                          // The web address follows the title until someone edits it.
                          if (!id && field.name === config.title && !formState.dirtyFields.slug && typeof value === "string") {
                            setValue("slug", slugify(value));
                          }
                        }}
                      />
                    )}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex flex-none justify-end gap-2 border-t p-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={formState.isSubmitting}>{text.actions.cancel}</Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? text.actions.saving : text.actions.save}
        </Button>
      </div>
    </form>
  );
}

/** The "new" route, in its dialog or as a page. */
export function NewRecord({ moduleKey, programs, imageBase }: Pick<Props, "moduleKey" | "programs" | "imageBase">) {
  const router = useRouter();
  const inDialog = useInDialog();
  const list = `/staff/${moduleKey}`;
  // A kept draft is only known in the browser, so the form waits for it.
  const inBrowser = useSyncExternalStore(() => () => {}, () => true, () => false);
  const form = !inBrowser ? <FormSkeleton /> : (
    <RecordForm
      moduleKey={moduleKey}
      row={null}
      programs={programs}
      imageBase={imageBase}
      onCancel={() => (inDialog ? router.back() : router.push(list))}
      onSaved={(id) => {
        // From a full page this must load a page too, not a dialog over the old form.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        if (!inDialog) return window.location.assign(`${list}/${id}`);
        router.replace(`${list}/${id}`);
        router.refresh();
      }}
    />
  );
  return (
    <>
      <RecordTitle>{text.record.formTitleNew(moduleText(moduleKey).one)}</RecordTitle>
      {inDialog ? form : <div className="mx-auto max-w-3xl rounded-lg border bg-card">{form}</div>}
    </>
  );
}
