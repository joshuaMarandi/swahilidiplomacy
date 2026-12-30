import { en } from "./en";

// Every word in the staff area comes from here. To add a language, copy en.ts,
// translate it (TypeScript checks that nothing is missing) and choose it here.
export type Dictionary = typeof en;
export const text: Dictionary = en;

const labels: Record<string, string> = { ...en.options };
/** The label for a stored value such as "in_review". */
export const optionLabel = (value: string) => labels[value] ?? value;
export const fieldLabel = (name: string) => (en.fields as Record<string, string>)[name] ?? name;
export const fieldHelp = (module: string, name: string) => {
  const help = en.help as Record<string, string>;
  return help[`${module}.${name}`] ?? help[name];
};
export const moduleText = (key: string) =>
  (en.modules as Record<string, { title: string; one: string; about: string; empty: string }>)[key];
