import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import starter from "@/content/starter.json";
import { createDatabase } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await createDatabase({ seed: true });
});
afterAll(() => db.close());

/** Runs statements and rolls them back, returning the rows of the last one. */
async function run(...statements: string[]) {
  let rows: Record<string, unknown>[] = [];
  await db.transaction(async (tx) => {
    for (const sql of statements) rows = (await tx.query<Record<string, unknown>>(sql)).rows;
    await tx.rollback();
  });
  return rows;
}

const event = (values: Record<string, string>) => {
  const row = {
    slug: "'e'",
    title: "'E'",
    description: "'Text'",
    starts_at: "'2027-01-10T18:00Z'",
    ends_at: "'2027-01-10T19:00Z'",
    venue: "'Room'",
    accessibility_contact: "'Contact'",
    status: "'published'",
    ...values,
  };
  return `insert into public.events (${Object.keys(row)}) values (${Object.values(row)}) returning *`;
};

describe("starter content", () => {
  it("matches seed.sql and is all published", async () => {
    for (const table of ["programs", "pages"] as const) {
      const rows = await run(`select slug, body, status from public.${table} order by sort_order`);
      expect(rows).toEqual(starter[table].map(({ slug, body }) => ({ slug, body, status: "published" })));
    }
  });
});

describe("web addresses", () => {
  it("stay fixed after publishing, including after unpublishing", async () => {
    await expect(run("update public.programs set slug = 'other' where slug = 'human-library'")).rejects.toThrow(/cannot change/);
    await expect(
      run(
        "update public.programs set status = 'draft' where slug = 'human-library'",
        "update public.programs set slug = 'other' where slug = 'human-library'",
      ),
    ).rejects.toThrow(/cannot change/);
  });

  it("can change while an item is still a draft", async () => {
    const rows = await run(
      "insert into public.programs (slug, title) values ('draft', 'D')",
      "update public.programs set slug = 'renamed' where slug = 'draft' returning slug",
    );
    expect(rows).toEqual([{ slug: "renamed" }]);
  });

  it.each(["Has Space", "UPPER", "-edge", "a--b"])("reject %s", async (slug) => {
    await expect(run(`insert into public.programs (slug, title) values ('${slug}', 'D')`)).rejects.toThrow();
  });
});

describe("publishing rules", () => {
  it("record the first publishing time themselves", async () => {
    const [row] = await run(event({ published_at: "'2001-01-01'" }));
    expect((row.published_at as Date).getFullYear()).toBeGreaterThan(2001);
  });

  it.each([
    ["an accessibility contact", { accessibility_contact: "null" }],
    ["a venue or online link", { venue: "null" }],
    ["a description", { description: "''" }],
  ])("a published event needs %s", async (_label, values) => {
    await expect(run(event(values))).rejects.toThrow(/events_published_is_complete/);
    await expect(run(event({ ...values, status: "'draft'" }))).resolves.toHaveLength(1);
  });

  it("events need a valid time zone, order of times and link", async () => {
    await expect(run(event({ time_zone: "'Mars/Base'" }))).rejects.toThrow(/Unknown time zone/);
    await expect(run(event({ ends_at: "'2027-01-10T17:00Z'" }))).rejects.toThrow(/events_end_after_start/);
    await expect(run(event({ rsvp_url: "'javascript:alert(1)'" }))).rejects.toThrow();
  });

  it("images need alt text", async () => {
    await expect(run(event({ image_path: "'a.webp'" }))).rejects.toThrow(/image_needs_alt/);
    await expect(run(event({ image_path: "'a.webp'", image_alt: "' '" }))).rejects.toThrow(/image_needs_alt/);
  });

  it("partners need approval and people need to have agreed", async () => {
    await expect(
      run("insert into public.partners (slug, name, status) values ('p', 'P', 'published')"),
    ).rejects.toThrow(/needs_approval/);
    await expect(
      run("insert into public.people (slug, name, status) values ('p', 'P', 'published')"),
    ).rejects.toThrow(/needs_consent/);
  });
});
