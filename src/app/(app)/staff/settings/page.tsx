import { notFound } from "next/navigation";
import { SettingsForm } from "@/components/staff/settings-form";
import { sessionClient } from "@/lib/supabase/server";
import { getStaff } from "@/staff/session";

export const metadata = { title: "Site settings" };

export default async function SettingsPage() {
  const staff = await getStaff();
  if (!staff.roles.some((role) => role === "publishing_lead" || role === "administrator")) notFound();
  const supabase = await sessionClient();
  // Read directly, not through the public cache.
  const { data, error } = await supabase
    .from("site_settings").select("contact_email, instagram_url, facebook_url, linkedin_url, youtube_url").single();
  if (error) throw new Error(`Settings could not be loaded: ${error.message}`);
  return <SettingsForm settings={data} />;
}
