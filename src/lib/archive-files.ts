import "server-only";
import { randomUUID } from "node:crypto";
import { serviceClient } from "@/lib/supabase/server";
import { cleanImage, fileTypes, hasScanner, imageTypes, MAX_FILE, sameType, scan, sniff } from "./files";

const BUCKET = "archive-private";

export type FileRequest = { name: string; type: string; size: number };
export type FileProblem = "fileType" | "fileSize" | "fileUnsafe" | "noScanner";
export type UploadSlot = { id: string; url: string };

export function fileProblem({ type, size }: FileRequest): FileProblem | null {
  if (!fileTypes.includes(type)) return "fileType";
  if (size <= 0 || size > MAX_FILE) return "fileSize";
  if (!imageTypes.includes(type) && !hasScanner) return "noScanner";
  return null;
}

/** Reserves a place in private storage and returns a one-time upload address. */
export async function reserveUpload(
  file: FileRequest,
  owner: { record_id: string } | { contribution_id: string },
  kind: "media" | "consent",
): Promise<UploadSlot> {
  const supabase = serviceClient();
  const id = randomUUID();
  const storage_path = `${kind}/${id}`;
  const upload = await supabase.storage.from(BUCKET).createSignedUploadUrl(storage_path);
  if (upload.error) throw upload.error;
  const { error } = await supabase.from("archive_files").insert({
    id, ...owner, kind, storage_path, original_name: file.name.slice(-200) || "file", mime_type: file.type,
  });
  if (error) throw error;
  return { id, url: upload.data.signedUrl };
}

/** Checks an uploaded file. It stays unusable unless every check passes. */
export async function checkUpload(id: string): Promise<FileProblem | null> {
  const supabase = serviceClient();
  const { data: row, error } = await supabase.from("archive_files").select("*").eq("id", id).eq("scan_state", "pending").single();
  if (error) throw error;
  const bucket = supabase.storage.from(BUCKET);
  const download = await bucket.download(row.storage_path);
  if (download.error) throw download.error;

  const refuse = async (problem: FileProblem) => {
    await bucket.remove([row.storage_path]);
    await supabase.from("archive_files").delete().eq("id", id);
    return problem;
  };
  if (download.data.size > MAX_FILE) return refuse("fileSize");
  const bytes = Buffer.from(await download.data.arrayBuffer());
  const actual = sniff(bytes);
  if (!actual || !sameType(row.mime_type, actual)) return refuse("fileType");

  let result = { mime_type: row.mime_type as string, byte_size: bytes.length };
  if (imageTypes.includes(actual)) {
    const clean = await cleanImage(bytes).catch(() => null);
    if (!clean) return refuse("fileType");
    const saved = await bucket.update(row.storage_path, clean, { contentType: "image/webp" });
    if (saved.error) throw saved.error;
    result = { mime_type: "image/webp", byte_size: clean.length };
  } else {
    if (!hasScanner) return refuse("noScanner");
    if (!(await scan(bytes))) return refuse("fileUnsafe");
  }
  const update = await supabase.from("archive_files").update({ ...result, scan_state: "clean" }).eq("id", id);
  if (update.error) throw update.error;
  return null;
}

export async function removeStored(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await serviceClient().storage.from(BUCKET).remove(paths);
  if (error) throw error;
}

export async function readStored(path: string) {
  const { data, error } = await serviceClient().storage.from(BUCKET).download(path);
  if (error) throw error;
  return data;
}

/** A link to one approved file that stops working after ten minutes. */
export async function temporaryLink(path: string) {
  const { data, error } = await serviceClient().storage.from(BUCKET).createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}
