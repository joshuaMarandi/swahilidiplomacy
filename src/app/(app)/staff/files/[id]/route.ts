import { readStored } from "@/lib/archive-files";
import { hasServiceKey, sessionClient } from "@/lib/supabase/server";
import { getModule } from "@/staff/session";

/** Private archive files, for archive staff only. They never have an address of their own. */
export async function GET(request: Request, { params }: RouteContext<"/staff/files/[id]">) {
  const { id } = await params;
  if (!(await getModule("records")) || !hasServiceKey || !/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const supabase = await sessionClient();
  const { data: file } = await supabase
    .from("archive_files").select("storage_path, original_name, mime_type").eq("id", id).eq("scan_state", "clean").maybeSingle();
  if (!file) return new Response("Not found", { status: 404 });
  const inline = file.mime_type.startsWith("image/") && !new URL(request.url).searchParams.has("download");
  return new Response(await readStored(file.storage_path), {
    headers: {
      "Content-Type": file.mime_type,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.original_name)}`,
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Cache-Control": "private, no-store",
    },
  });
}
