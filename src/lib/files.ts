import "server-only";
import { connect } from "node:net";
import sharp from "sharp";

export const MAX_FILE = 25 * 1024 * 1024;
export const imageTypes = ["image/jpeg", "image/png", "image/webp"];
export const fileTypes = [
  ...imageTypes, "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "video/mp4", "video/webm", "application/pdf",
];

export const hasScanner = Boolean(process.env.CLAMAV_HOST);

/** What a file really is, from its first bytes. The name and claimed type prove nothing. */
export function sniff(bytes: Buffer): string | null {
  const ascii = (from: number, to: number) => bytes.subarray(from, to).toString("latin1");
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(1, 4) === "PNG" && bytes[0] === 0x89) return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE") return "audio/wav";
  if (ascii(0, 4) === "OggS") return "audio/ogg";
  if (ascii(0, 5) === "%PDF-") return "application/pdf";
  if (ascii(4, 8) === "ftyp") return ascii(8, 11) === "M4A" ? "audio/mp4" : "video/mp4";
  if (bytes.readUInt32BE(0) === 0x1a45dfa3) return "video/webm";
  if (ascii(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2)) return "audio/mpeg";
  return null;
}

/** Same kind of file: an audio recorder may label its MP4 or WebM file as video. */
export const sameType = (claimed: string, actual: string) =>
  claimed === actual || (claimed === "audio/mp4" && actual === "video/mp4");

/** Redraws an image from its pixels. Location, camera details and anything hidden in the file are left behind. */
export async function cleanImage(bytes: Buffer, maxSize = 2400) {
  return sharp(bytes, { limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: maxSize, height: maxSize, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
}

/** Asks a ClamAV server whether a file is safe. Anything but a clear yes counts as no. */
export function scan(bytes: Buffer): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const socket = connect({ host: process.env.CLAMAV_HOST!, port: Number(process.env.CLAMAV_PORT || 3310) });
    let reply = "";
    socket.setTimeout(60_000, () => socket.destroy(new Error("The virus scanner did not answer in time.")));
    socket.on("error", reject);
    socket.on("data", (data) => (reply += data.toString("latin1")));
    socket.on("close", () => {
      if (/: OK\0?\s*$/.test(reply)) resolve(true);
      else if (reply.includes("FOUND")) resolve(false);
      else reject(new Error(`The virus scanner answered: ${reply.slice(0, 200) || "nothing"}`));
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      for (let start = 0; start < bytes.length; start += 65536) {
        const chunk = bytes.subarray(start, start + 65536);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}
