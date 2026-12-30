import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { contactSchema, contributionSchema, joinSchema } from "@/lib/forms";
import { cleanImage, sameType, sniff } from "@/lib/files";
import { modules, type ModuleConfig } from "@/staff/modules";
import { formSchema, fromForm, fromLocal, slugify, toForm, toLocal } from "@/staff/values";

vi.mock("server-only", () => ({}));

describe("event times", () => {
  it("are kept as typed, whatever the time zone", () => {
    expect(fromLocal("2027-01-10T18:00", "America/Los_Angeles")).toBe("2027-01-11T02:00:00.000Z");
    expect(fromLocal("2027-07-10T18:00", "America/Los_Angeles")).toBe("2027-07-11T01:00:00.000Z");
    expect(fromLocal("2027-01-10T18:00", "Africa/Dar_es_Salaam")).toBe("2027-01-10T15:00:00.000Z");
  });
  it.each(["America/Los_Angeles", "Europe/London", "Africa/Cairo", "UTC"])("survive a round trip in %s", (zone) => {
    for (const local of ["2027-03-14T01:30", "2027-03-14T03:30", "2027-11-07T00:30", "2027-11-07T12:00", "2027-12-31T23:59"]) {
      expect(toLocal(fromLocal(local, zone), zone)).toBe(local);
    }
  });
});

describe("web addresses", () => {
  it.each([["Àfrica Évening: Tales!", "africa-evening-tales"], ["Ng'ombe wa Baba", "ngombe-wa-baba"], ["  --  ", ""], ["a".repeat(140), "a".repeat(100)]])(
    "%s", (title, slug) => expect(slugify(title)).toBe(slug));
});

describe("staff forms", () => {
  const events = modules.events as ModuleConfig, people = modules.people as ModuleConfig;
  it("turn blank choices into nothing, and keep blank text", () => {
    const values = { ...toForm(events, null), title: "T", slug: "t", starts_at: "2027-01-10T18:00", ends_at: "2027-01-10T19:00" };
    const row = fromForm(events, formSchema(events).parse(values), null);
    expect(row).toMatchObject({ program_id: null, venue: null, description: "", starts_at: "2027-01-11T02:00:00.000Z", state: "scheduled" });
  });
  it("refuse an end before the start, an image without a description, and unsafe links", () => {
    const values = { ...toForm(events, null), title: "T", slug: "t", starts_at: "2027-01-10T18:00", ends_at: "2027-01-10T17:00", image_path: "a", online_url: "javascript:alert(1)" };
    const paths = (v: unknown) => formSchema(events).safeParse(v).error?.issues.map(({ path }) => path[0]).sort();
    expect(paths(values)).toEqual(["ends_at", "image_alt", "online_url"]);
    expect(paths({ ...values, online_url: "" })).toEqual(["ends_at", "image_alt"]);
  });
  it("keep the date a confirmation was first given", () => {
    const values = { ...toForm(people, null), name: "N", slug: "n", consent_confirmed_at: true };
    expect(fromForm(people, values, { consent_confirmed_at: "2026-01-01" }).consent_confirmed_at).toBe("2026-01-01");
    expect(fromForm(people, { ...values, consent_confirmed_at: false }, { consent_confirmed_at: "2026-01-01" }).consent_confirmed_at).toBeNull();
  });
});

describe("public forms", () => {
  it("need a real email address", () => {
    expect(joinSchema.safeParse({ name: "A", email: "nope", interests: [] }).success).toBe(false);
    expect(joinSchema.parse({ name: " A ", email: "a@example.test", interests: [], newsletter: "on" })).toMatchObject({ name: "A", newsletter: true, organisation: null });
  });
  it("ask a partner for the group's name", () => {
    const form = { kind: "partner", name: "A", email: "a@example.test", message: "Hi" };
    expect(contactSchema.safeParse(form).success).toBe(false);
    expect(contactSchema.safeParse({ ...form, organisation: "G" }).success).toBe(true);
  });
  it("ask whose material it is, and refuse restricted material", () => {
    const form = { contact_name: "A", contact_email: "a@example.test", display_name: "A", title: "T", description: "D", language: "L", ownership: "mine", access_preference: "public", not_restricted: "on" };
    expect(contributionSchema.parse(form)).toMatchObject({ allows_display: false, allows_reuse: false });
    expect(contributionSchema.safeParse({ ...form, ownership: "community" }).success).toBe(false);
    expect(contributionSchema.safeParse({ ...form, not_restricted: undefined }).success).toBe(false);
  });
});

describe("uploaded files", () => {
  it("are recognised by their contents", () => {
    const from = (start: string) => Buffer.concat([Buffer.from(start, "latin1"), Buffer.alloc(16)]);
    expect(sniff(from("\xff\xd8\xff"))).toBe("image/jpeg");
    expect(sniff(from("\x89PNG"))).toBe("image/png");
    expect(sniff(from("RIFF\0\0\0\0WAVE"))).toBe("audio/wav");
    expect(sniff(from("%PDF-1.7"))).toBe("application/pdf");
    expect(sniff(from("<script>alert(1)</script>"))).toBeNull();
    expect(sniff(from("MZ"))).toBeNull();
    expect(sniff(Buffer.alloc(0))).toBeNull();
    expect(sameType("image/png", "application/pdf")).toBe(false);
  });
  it("lose their camera and location details", async () => {
    const photo = await sharp({ create: { width: 3000, height: 20, channels: 3, background: "green" } })
      .withExif({ IFD0: { Artist: "Private Name" }, IFD3: { GPSLatitude: "44/1 3/1 0/1" } }).jpeg().toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const clean = await sharp(await cleanImage(photo)).metadata();
    expect(clean.exif).toBeUndefined();
    expect(clean).toMatchObject({ format: "webp", width: 2400 });
  });
});
