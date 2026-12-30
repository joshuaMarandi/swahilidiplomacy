import "server-only";
import { site } from "./site";

const key = process.env.RESEND_API_KEY;
const from = process.env.EMAIL_FROM;

/**
 * Sends a plain text email and says whether it went out. The wording is always
 * fixed: nothing a visitor typed is repeated, so forms cannot be used to send
 * someone else's message.
 */
export async function sendEmail(to: string, subject: string, lines: string[]) {
  if (!key || !from) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text: [...lines, `${site.name}\n${site.url}`].join("\n\n") }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error("Email was not sent:", response.status);
    return response.ok;
  } catch (error) {
    console.error("Email was not sent:", error instanceof Error ? error.message : error);
    return false;
  }
}
