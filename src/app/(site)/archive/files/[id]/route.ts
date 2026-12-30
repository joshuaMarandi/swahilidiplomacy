import { getPublicFilePath } from "@/lib/archive";
import { temporaryLink } from "@/lib/archive-files";
import { hasServiceKey } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Approved files of published records. Checked on every visit, so a takedown works at once. */
export async function GET(_: Request, { params }: RouteContext<"/archive/files/[id]">) {
  const path = hasServiceKey ? await getPublicFilePath((await params).id) : null;
  if (!path) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(null, { status: 302, headers: { Location: await temporaryLink(path), "Cache-Control": "private, max-age=60" } });
}
