import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasDatabase } from "@/lib/supabase/env";
import { sessionClient } from "@/lib/supabase/server";
import { modules, roleNames, type ModuleConfig, type ModuleKey } from "./modules";

const summarySchema = z.object({
  display_name: z.string(),
  is_active: z.boolean(),
  roles: z.array(z.enum(roleNames)),
  counts: z.object({ submissions: z.number(), contributions: z.number() }),
});

export type Staff = z.infer<typeof summarySchema> & { id: string; email: string };

/** Session, roles and menu counts, loaded once per request. */
export const getStaff = cache(async (): Promise<Staff> => {
  if (!hasDatabase) redirect("/staff/login");
  const supabase = await sessionClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/staff/login");
  if (data.claims.aal !== "aal2") redirect("/staff/mfa");
  const summary = await supabase.rpc("staff_summary");
  if (summary.error) throw new Error(`Staff details could not be loaded: ${summary.error.message}`);
  return { ...summarySchema.parse(summary.data), id: data.claims.sub, email: String(data.claims.email ?? "") };
});

export const allowed = (staff: Pick<Staff, "roles">, config: ModuleConfig) =>
  config.roles.some((role) => staff.roles.includes(role));

/** The module, if it exists and this person may use it. */
export async function getModule(key: string) {
  const staff = await getStaff();
  const config = Object.hasOwn(modules, key) ? (modules[key as ModuleKey] as ModuleConfig) : null;
  return config && allowed(staff, config) ? { staff, config } : null;
}
