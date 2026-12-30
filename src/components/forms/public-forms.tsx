"use client";

import { useActionState } from "react";
import { contact, join, requestTakedown } from "@/app/actions/forms";
import { interests, type FormState } from "@/lib/forms";
import { Field, Notice, Outcome, Send, Tick, Trap } from "./fields";

const idle: FormState = { status: "idle" };
const box = "panel panel-feature on-light mx-auto max-w-2xl";
const newsletter = "Also send me the newsletter. You can stop it at any time.";

export function JoinForm() {
  const [state, action, busy] = useActionState(join, idle);
  if (state.status === "sent") return <div className={box}><Outcome state={state} thanks="We have your message. The student team will write back to you." /></div>;
  return (
    <form action={action} className={`${box} space-y-6`} noValidate>
      <Outcome state={state} thanks="" />
      <Trap />
      <Field name="name" label="Name" state={state} required maxLength={160} autoComplete="name" />
      <Field name="email" label="Email" type="email" state={state} required maxLength={254} autoComplete="email" />
      <Field name="organisation" label="University, school or group" state={state} maxLength={200} autoComplete="organization" />
      <fieldset>
        <legend className="text-base font-medium">What interests you? <span className="font-normal text-muted-foreground">(optional)</span></legend>
        {interests.map((interest) => <Tick key={interest} name="interests" value={interest} label={interest} state={state} />)}
      </fieldset>
      <Field name="accessibility_needs" label="Anything that would help you take part" type="textarea" state={state} maxLength={1000} help="For example captions, step-free access or large print. You do not need to give a reason." />
      <Tick name="newsletter" label={newsletter} state={state} />
      <Notice />
      <Send busy={busy}>Join us</Send>
    </form>
  );
}

export function ContactForm() {
  const [state, action, busy] = useActionState(contact, idle);
  if (state.status === "sent") return <div className={box}><Outcome state={state} thanks="We have your message. The student team will write back to you." /></div>;
  return (
    <form action={action} className={`${box} space-y-6`} noValidate>
      <Outcome state={state} thanks="" />
      <Trap />
      <Field
        name="kind" label="What is this about?" type="select" state={state} required
        options={[{ value: "contact", label: "A question or idea" }, { value: "partner", label: "Working together" }]}
      />
      <Field name="name" label="Name" state={state} required maxLength={160} autoComplete="name" />
      <Field name="organisation" label="Group or organisation" state={state} maxLength={200} autoComplete="organization" help="Needed if you would like to work together." />
      <Field name="email" label="Email" type="email" state={state} required maxLength={254} autoComplete="email" />
      <Field name="message" label="Message" type="textarea" state={state} required maxLength={5000} />
      <Tick name="newsletter" label={newsletter} state={state} />
      <Notice />
      <Send busy={busy}>Send message</Send>
    </form>
  );
}

export function TakedownForm({ item }: { item: string }) {
  const [state, action, busy] = useActionState(requestTakedown, idle);
  if (state.status === "sent") return <div className={box}><Outcome state={state} thanks="We have your request and will look into it. The student team will write back to you." /></div>;
  return (
    <form action={action} className={`${box} space-y-6`} noValidate>
      <Outcome state={state} thanks="" />
      <Trap />
      <Field name="about_item" label="What should we look at?" state={state} required maxLength={500} defaultValue={item} help="The archive number or the address of the page." />
      <Field name="message" label="What is wrong, and what would you like us to do?" type="textarea" state={state} required maxLength={5000} help="You do not need to prove legal ownership." />
      <Field name="name" label="Name" state={state} required maxLength={160} autoComplete="name" />
      <Field name="email" label="Email" type="email" state={state} required maxLength={254} autoComplete="email" />
      <Notice />
      <Send busy={busy}>Send request</Send>
    </form>
  );
}
