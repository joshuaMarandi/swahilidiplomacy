import { text } from "@/i18n";

/** Turns a database refusal into something the person can act on. */
export function explain(error: { code?: string; message: string }) {
  const { code, message } = error;
  const e = text.errors;
  const constraint = Object.keys(e.needs).find((name) => message.includes(name));
  if (constraint) return `${e.incomplete}${e.needs[constraint]}.`;
  if (message.includes("not been approved")) return e.contributionNotApproved;
  if (message.includes("web address cannot change")) return e.slugFixed;
  if (message.includes("your own role") || message.includes("this account status")) return e.ownRole;
  if (message.includes("_needs_alt") || message.includes("needs_description")) return text.validation.alt;
  if (message.includes("end_after_start")) return text.validation.end;
  if (code === "23505") return e.slugTaken;
  if (code === "42501") return e.denied;
  console.error("Staff action failed:", code, message);
  return text.toast.failed;
}
