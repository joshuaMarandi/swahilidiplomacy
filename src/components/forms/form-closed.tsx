import { EmptyState } from "@/components/site/section";
import { getSettings } from "@/lib/content";

/** Shown until the database and its private key are set up. A form that cannot save must not look open. */
export async function FormClosed() {
  const { contact_email: email } = await getSettings();
  return (
    <EmptyState>
      This form is not open yet.{" "}
      {email ? (
        <>Until it is, please email <a href={`mailto:${email}`} className="break-words underline underline-offset-4">{email}</a>.</>
      ) : "Please check back soon."}
    </EmptyState>
  );
}
