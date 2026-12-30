"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { contribute, finishContributionFile } from "@/app/actions/forms";
import type { FormState } from "@/lib/forms";
import { putFile } from "@/lib/upload-client";
import { Field, Notice, Outcome, Send, Tick, Trap } from "./fields";

const heading = "border-t pt-6 text-xl";

export function ContributeForm({ onlyImages }: { onlyImages: boolean }) {
  const [state, setState] = useState<FormState>({ status: "idle" });
  const [fileNotes, setFileNotes] = useState<string[]>([]);
  const [busy, start] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const files = form.getAll("files").filter((file): file is File => file instanceof File && file.size > 0);
    form.delete("files");
    start(async () => {
      try {
        const result = await contribute(form, files.map(({ name, type, size }) => ({ name, type, size })));
        const notes: string[] = [];
        for (const [i, slot] of (result.slots ?? []).entries()) {
          const problem = await putFile(slot.url, files[i])
            .then(() => finishContributionFile(slot.id))
            .catch(() => "This file could not be sent.");
          if (problem) notes.push(`${files[i].name}: ${problem}`);
        }
        setFileNotes(notes);
        setState({ status: result.status, message: result.message, fields: result.fields });
      } catch {
        setState({ status: "error", message: "We could not send this. Please check your connection and try again." });
      }
    });
  };

  if (state.status === "sent") {
    return (
      <div className="panel panel-feature on-light mx-auto max-w-2xl">
        <Outcome state={state} thanks="We have your contribution. Nothing is published yet. The team reviews rights and context first, and will write to you before anything appears." />
        {fileNotes.length > 0 && (
          <div role="alert" className="mt-6 border-t pt-5">
            <p>Your words arrived, but these files did not. We will ask you for them by email.</p>
            <ul className="mt-2 list-disc pl-6">{fileNotes.map((note) => <li key={note} className="break-words">{note}</li>)}</ul>
          </div>
        )}
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="panel panel-feature on-light mx-auto max-w-2xl space-y-6">
      <Outcome state={state} thanks="" />
      <Trap />
      <h3 className="text-xl">About you</h3>
      <Field name="contact_name" label="Your name" state={state} required maxLength={160} autoComplete="name" help="Private. Only the student team sees it." />
      <Field name="contact_email" label="Your email" type="email" state={state} required maxLength={254} autoComplete="email" help="Private. We write to you here." />
      <Field name="display_name" label="Name to show with it" state={state} required maxLength={160} help="Your name, or any other name you prefer." />

      <h3 className={heading}>What you would like to share</h3>
      <Field name="title" label="Title" state={state} required maxLength={200} />
      <Field name="description" label="Your story or description" type="textarea" state={state} required maxLength={10000} />
      <Field name="language" label="Language" state={state} required maxLength={100} help="The language you wrote or recorded it in." />
      <Field name="translation" label="Translation" type="textarea" state={state} maxLength={10000} help="If you have one, in English or Swahili." />
      <Field name="origin" label="Place or community it comes from" state={state} maxLength={200} help="Only as much as you want to share. Please do not give the exact location of a sensitive or sacred place." />
      <Field
        name="files" label="Files" type="file" multiple state={state}
        accept={onlyImages ? "image/jpeg,image/png,image/webp" : "image/jpeg,image/png,image/webp,audio/*,video/mp4,video/webm,application/pdf"}
        help={onlyImages
          ? "Up to 5 images, 25 MB each. We remove location and camera details from them. For sound, video or documents, tell us in your description and we will arrange it by email."
          : "Up to 5 images, sound recordings, videos or PDFs, 25 MB each. We remove location and camera details from images."}
      />

      <h3 className={heading}>Whose it is</h3>
      <Field
        name="ownership" label="Who does this belong to?" type="select" state={state} required
        options={[
          { value: "mine", label: "Me: I made it, or it is my own story" },
          { value: "with_permission", label: "Someone else, who gave me permission" },
          { value: "community", label: "A community I am part of" },
          { value: "unsure", label: "I am not sure" },
        ]}
      />
      <Field name="ownership_note" label="Tell us more about that" type="textarea" state={state} maxLength={2000} help="Needed unless it is your own. Who does it belong to, and what have they agreed to? If a community holds this knowledge, we need to speak with someone who can decide for it." />

      <h3 className={heading}>What you agree to</h3>
      <fieldset>
        <legend className="text-base">Each one is separate. Tick only what you are happy with. You can change your mind later.</legend>
        <Tick name="allows_recording" label="I agree to being recorded, or to this recording being kept" state={state} />
        <Tick name="allows_display" label="I agree to it being shown on this website" state={state} />
        <Tick name="allows_reuse" label="I agree to others reusing it, with credit" state={state} />
        <Tick name="allows_translation" label="I agree to it being translated" state={state} />
      </fieldset>
      <Field
        name="access_preference" label="Who may see it?" type="select" state={state} required
        options={[{ value: "public", label: "Everyone, once it is reviewed" }, { value: "ask_first", label: "Talk with me before publishing anything" }]}
      />
      <Tick name="not_restricted" label="This is not sacred, secret or restricted community material" state={state} required />
      <p className="text-base text-muted-foreground">
        Read how we handle these questions in our{" "}
        <Link href="/policies/cultural-permissions" className="underline underline-offset-4">cultural permissions policy</Link>.
      </p>
      <Notice> and to review your contribution</Notice>
      <Send busy={busy}>Send contribution</Send>
    </form>
  );
}
