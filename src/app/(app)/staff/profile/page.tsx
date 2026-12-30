import { ProfileForm } from "@/components/staff/settings-form";
import { optionLabel, text } from "@/i18n";
import { getStaff } from "@/staff/session";

export const metadata = { title: text.shell.profile };

export default async function ProfilePage() {
  const staff = await getStaff();
  return <ProfileForm name={staff.display_name} email={staff.email} roles={staff.roles.map(optionLabel).join(", ") || text.shell.noRole} />;
}
