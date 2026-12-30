import { redirect } from "next/navigation";
import { TwoStep } from "@/components/staff/auth-forms";
import { hasDatabase } from "@/lib/supabase/env";
import { sessionClient } from "@/lib/supabase/server";

export default async function MfaPage({ searchParams }: PageProps<"/staff/mfa">) {
  if (!hasDatabase) redirect("/staff/login");
  const { next } = await searchParams;
  const supabase = await sessionClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) redirect("/staff/login");
  return <TwoStep factorId={data.totp[0]?.id ?? null} next={typeof next === "string" ? next : "/staff"} />;
}
