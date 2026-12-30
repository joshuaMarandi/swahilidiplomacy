import type { PGlite, Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDatabase, staffRoles, userIds, type Actor, type StaffRole } from "./harness";

let db: PGlite;
const archiveStaff: StaffRole[] = ["archive_curator", "publishing_lead", "administrator"];
const outsiders: Actor[] = ["no_role", "deactivated", "journal_editor", "events_editor"];

const ids = {
  offer: "10000000-0000-4000-8000-000000000001",
  community: "10000000-0000-4000-8000-000000000002",
  live: "20000000-0000-4000-8000-000000000001",
  hidden: "20000000-0000-4000-8000-000000000002",
  liveFile: "30000000-0000-4000-8000-000000000001",
  hiddenFile: "30000000-0000-4000-8000-000000000002",
};

const offer = (id: string, ownership: string) => `insert into public.contributions
  (id, contact_name, contact_email, display_name, title, description, language, ownership, ownership_note, allows_display)
  values ('${id}', 'Private Name', 'private@example.test', 'Pen Name', 'Lullaby', 'Words', 'Swahili', '${ownership}', 'x', true)`;
const complete = `summary = 'S', credit = 'C', rights_statement = 'R', languages = '{Swahili}',
  consent_display = 'granted', permission_evidence = 'E'`;

const run = (actor: Actor, sql: string, options?: { mfa: boolean }) =>
  as(db, actor, async (tx) => (await tx.query(sql)).affectedRows, options);
const count = (actor: Actor, from: string, options?: { mfa: boolean }) =>
  as(db, actor, async (tx) => Number((await tx.query<{ n: number }>(`select count(*) n from ${from}`)).rows[0].n), options);
const value = async (tx: Transaction, sql: string) => Object.values((await tx.query<Record<string, unknown>>(sql)).rows[0] ?? {})[0];

beforeAll(async () => {
  db = await createDatabase();
  await db.exec(`insert into public.submissions (kind, name, email) values
    ('join', 'A', 'a@example.test'), ('contact', 'B', 'b@example.test'), ('takedown', 'C', 'c@example.test')`);
  await db.exec(offer(ids.offer, "mine"));
  await db.exec(offer(ids.community, "community"));
  await db.exec(`insert into public.archive_records (id, slug, title, collection, format, reviewer_notes) values
    ('${ids.live}', 'live', 'Live', 'sauti', 'story', 'secret'), ('${ids.hidden}', 'hidden', 'Hidden', 'sauti', 'story', 'secret');
    update public.archive_records set ${complete}, status = 'published' where slug = 'live';
    insert into public.archive_files (id, record_id, storage_path, original_name, mime_type, scan_state, is_public, alt_text) values
    ('${ids.liveFile}', '${ids.live}', 'a', 'a.webp', 'image/webp', 'clean', true, 'A'),
    ('${ids.hiddenFile}', '${ids.hidden}', 'b', 'b.webp', 'image/webp', 'clean', true, 'B');
    insert into public.archive_exhibitions (slug, title, summary, status) values
    ('live', 'Live', 'S', 'published'), ('hidden', 'Hidden', '', 'draft')`);
});
afterAll(() => db.close());

describe("form messages", () => {
  const seen: Record<StaffRole, number> = {
    archive_curator: 1, journal_editor: 0, events_editor: 2, publishing_lead: 3, administrator: 3,
  };
  it.each(staffRoles)("%s sees only the messages of that role", async (role) => {
    expect(await count(role, "public.submissions")).toBe(seen[role]);
    expect(await run(role, "update public.submissions set state = 'done'")).toBe(seen[role]);
  });
  it("are closed to everyone else, and without two-step sign-in", async () => {
    await expect(count("anon", "public.submissions")).rejects.toThrow(/permission denied/);
    expect(await count("no_role", "public.submissions")).toBe(0);
    expect(await count("deactivated", "public.submissions")).toBe(0);
    expect(await count("administrator", "public.submissions", { mfa: false })).toBe(0);
  });
  it.each<Actor>(["anon", "administrator"])("cannot be written directly by %s", async (actor) => {
    await expect(run(actor, "insert into public.submissions (kind, name, email) values ('join', 'X', 'x@example.test')")).rejects.toThrow(/permission denied/);
  });
  it("cannot have their words changed by staff", async () => {
    await expect(run("administrator", "update public.submissions set message = 'x'")).rejects.toThrow(/permission denied/);
  });
  it("leave no personal details in the audit log when deleted", async () => {
    await db.transaction(async (tx) => {
      await tx.exec("delete from public.submissions where name = 'A'");
      const logged = String(await value(tx, "select old_values::text from public.audit_log where table_name = 'submissions' order by id desc limit 1"));
      expect(logged).toContain("(private)");
      expect(logged).not.toContain("a@example.test");
      await tx.rollback();
    });
  });
});

describe("spam limits", () => {
  it("allow only the given number of tries, for each sender apart", async () => {
    await db.transaction(async (tx) => {
      const take = (key: string) => value(tx, `select public.take_form_slot('${key}', 2, '1 hour')`);
      expect([await take("k"), await take("k"), await take("k"), await take("other")]).toEqual([true, true, false, true]);
      await tx.rollback();
    });
  });
  it.each<Actor>(["anon", "administrator"])("cannot be touched by %s", async (actor) => {
    await expect(run(actor, "select public.take_form_slot('k', 1, '1 hour')")).rejects.toThrow(/permission denied/);
    await expect(count(actor, "public.form_attempts")).rejects.toThrow(/permission denied/);
  });
});

describe("archive access", () => {
  const tables = ["contributions", "archive_records", "archive_files", "archive_exhibitions"];
  it.each(archiveStaff)("%s sees everything", async (role) => {
    for (const table of tables) expect(await count(role, `public.${table}`)).toBe(2);
  });
  it.each(outsiders)("%s sees nothing through the staff area", async (actor) => {
    for (const table of tables) expect(await count(actor, `public.${table}`)).toBe(0);
    await expect(run(actor, "insert into public.archive_records (slug, title, collection, format) values ('n', 'N', 'sauti', 'story')")).rejects.toThrow(/row-level security/);
  });
  it("needs two-step sign-in", async () => {
    for (const table of tables) expect(await count("administrator", `public.${table}`, { mfa: false })).toBe(0);
  });
  it("shows the public published things only", async () => {
    const slugs = (table: string) => as(db, "anon", async (tx) => (await tx.query<{ slug: string }>(`select slug from public.${table}`)).rows.map((r) => r.slug));
    expect(await slugs("archive_records")).toEqual(["live"]);
    expect(await slugs("archive_exhibitions")).toEqual(["live"]);
    expect(await as(db, "anon", async (tx) => (await tx.query("select id from public.archive_files")).rows)).toEqual([{ id: ids.liveFile }]);
    await expect(run("anon", "select id from public.contributions")).rejects.toThrow(/permission denied/);
  });
  it.each(["contact", "contribution_id", "permission_evidence", "community_authority", "reviewer_notes",
    "consent_display", "is_collective", "created_at"])("never lets the public read %s", async (column) => {
    await expect(run("anon", `select ${column} from public.archive_records`)).rejects.toThrow(/permission denied/);
  });
  it.each(["storage_path", "original_name", "contribution_id"])("never lets the public read a file's %s", async (column) => {
    await expect(run("anon", `select ${column} from public.archive_files`)).rejects.toThrow(/permission denied/);
  });
  it("does not let staff call a file checked, or add one past the server", async () => {
    await expect(run("administrator", "update public.archive_files set scan_state = 'clean'")).rejects.toThrow(/permission denied/);
    await expect(run("administrator", `insert into public.archive_files (record_id, storage_path, original_name, mime_type) values ('${ids.live}', 'c', 'c', 'x')`)).rejects.toThrow(/permission denied/);
  });
  it("gives nobody direct access to stored files", async () => {
    await db.exec("insert into storage.objects (bucket_id, name) values ('archive-private', 'a')");
    for (const actor of ["anon", "administrator"] as const) {
      expect(await count(actor, "storage.objects where bucket_id = 'archive-private'")).toBe(0);
    }
    await expect(run("administrator", "insert into storage.objects (bucket_id, name) values ('archive-private', 'z')")).rejects.toThrow(/row-level security/);
  });
});

describe("publishing an archive record", () => {
  const publish = (change: string) =>
    run("archive_curator", `update public.archive_records set ${complete}, status = 'published', ${change} where slug = 'hidden'`);
  it("works when everything is in order", async () => expect(await publish("title = 'T'")).toBe(1));
  it.each([
    ["a summary", "summary = ''"], ["a credit", "credit = ''"], ["a rights statement", "rights_statement = ' '"],
    ["a language", "languages = '{}'"], ["display consent", "consent_display = 'refused'"],
    ["evidence of permission", "permission_evidence = ''"], ["recording consent for sound", "format = 'audio'"],
    ["translation consent for a translation", "translation = 'T'"],
    ["community authority for collective knowledge", "is_collective = true"],
  ])("needs %s", async (_, change) => {
    // The same column may be named twice, so the change goes in on its own.
    await expect(as(db, "archive_curator", async (tx) => {
      await tx.query(`update public.archive_records set ${complete} where slug = 'hidden'`);
      await tx.query(`update public.archive_records set ${change} where slug = 'hidden'`);
      await tx.query("update public.archive_records set status = 'published' where slug = 'hidden'");
    })).rejects.toThrow(/archive_published/);
  });
  it("keeps the archive number for good", async () => {
    await as(db, "administrator", async (tx) => {
      await tx.query("update public.archive_records set code = 'PAM-9999' where slug = 'live'");
      expect(await value(tx, "select code from public.archive_records where slug = 'live'")).toMatch(/^PAM-000\d$/);
    });
  });
});

describe("reviewing a contribution", () => {
  const move = (tx: Transaction, state: string, id = ids.offer) => tx.query(`update public.contributions set state = '${state}' where id = '${id}'`);
  const make = async (tx: Transaction, id = ids.offer) => {
    await move(tx, "in_review", id);
    await move(tx, "approved", id);
    return String(await value(tx, `select public.create_record_from_contribution('${id}')`));
  };
  it("cannot skip the review", async () => {
    await expect(as(db, "archive_curator", (tx) => move(tx, "approved"))).rejects.toThrow(/cannot go from/);
    await expect(run("archive_curator", `select public.create_record_from_contribution('${ids.offer}')`)).rejects.toThrow(/not been approved/);
  });
  it("cannot be marked published without a published record", async () => {
    await expect(as(db, "archive_curator", async (tx) => { await make(tx); await move(tx, "published"); })).rejects.toThrow(/Publish the archive record/);
  });
  it.each(["withdrawn", "restricted"])("takes the record off the website when %s", async (state) => {
    await as(db, "archive_curator", async (tx) => {
      const record = await make(tx);
      await tx.query(`update public.archive_records set rights_statement = 'R', permission_evidence = 'E', status = 'published' where id = '${record}'`);
      expect(await value(tx, `select state from public.contributions where id = '${ids.offer}'`)).toBe("published");
      await move(tx, state);
      expect(await value(tx, `select status from public.archive_records where id = '${record}'`)).toBe("draft");
      await expect(tx.query(`update public.archive_records set status = 'published' where id = '${record}'`)).rejects.toThrow(/not been approved/);
    });
  });
  it("goes back to approved when its record is unpublished or deleted", async () => {
    for (const end of ["update public.archive_records set status = 'draft'", "delete from public.archive_records"]) {
      await as(db, "archive_curator", async (tx) => {
        const record = await make(tx);
        await tx.query(`update public.archive_records set rights_statement = 'R', permission_evidence = 'E', status = 'published' where id = '${record}'`);
        await tx.query(`${end} where id = '${record}'`);
        expect(await value(tx, `select state from public.contributions where id = '${ids.offer}'`)).toBe("approved");
      });
    }
  });
  it("carries consent over only for a person's own material", async () => {
    const consent = (id: string) => as(db, "archive_curator", async (tx) => {
      const record = await make(tx, id);
      return (await tx.query(`select consent_display, consent_reuse, is_collective from public.archive_records where id = '${record}'`)).rows[0];
    });
    expect(await consent(ids.offer)).toEqual({ consent_display: "granted", consent_reuse: "not_recorded", is_collective: false });
    expect(await consent(ids.community)).toEqual({ consent_display: "not_recorded", consent_reuse: "not_recorded", is_collective: true });
  });
});

describe("accounts and summaries", () => {
  const save = (person: string, roles: string) => `select public.save_staff('${person}', 'Name', true, '{${roles}}')`;
  it("only an administrator can list or change accounts", async () => {
    expect(await count("administrator", "public.list_staff()")).toBe(Object.keys(userIds).length);
    for (const role of staffRoles.filter((r) => r !== "administrator")) {
      expect(await count(role, "public.list_staff()")).toBe(0);
      await expect(run(role, save(userIds.no_role, "administrator"))).rejects.toThrow(/Only an administrator/);
    }
    await expect(run("administrator", save(userIds.no_role, "events_editor"), { mfa: false })).rejects.toThrow(/Only an administrator/);
    await expect(count("anon", "public.list_staff()")).rejects.toThrow(/permission denied/);
  });
  it("replaces a person's roles, but never the administrator's own", async () => {
    await as(db, "administrator", async (tx) => {
      await tx.query(save(userIds.events_editor, "archive_curator"));
      expect((await tx.query(`select role from public.staff_roles where user_id = '${userIds.events_editor}'`)).rows).toEqual([{ role: "archive_curator" }]);
    });
    await expect(run("administrator", save(userIds.administrator, "administrator,journal_editor"))).rejects.toThrow();
  });
  it("counts only what a person may see", async () => {
    const counts = (actor: Actor) => as(db, actor, async (tx) => ((await value(tx, "select public.staff_summary()")) as { counts: object }).counts);
    expect(await counts("archive_curator")).toEqual({ submissions: 1, contributions: 2 });
    expect(await counts("events_editor")).toEqual({ submissions: 2, contributions: 0 });
  });
  it("shows history to the right roles, without contents", async () => {
    const history = `public.record_history('archive_records', '${ids.live}')`;
    expect(await count("archive_curator", history)).toBeGreaterThan(0);
    expect(await count("events_editor", history)).toBe(0);
    await db.transaction(async (tx) => {
      const log = JSON.stringify((await tx.query(`select * from public.audit_log where record_id = '${ids.live}'`)).rows);
      expect(log).not.toContain("secret");
    });
  });
});
