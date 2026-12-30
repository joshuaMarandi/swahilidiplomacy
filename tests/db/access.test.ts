import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createDatabase, staffRoles, userIds, type Actor, type StaffRole } from "./harness";

let db: PGlite;

// One published and one draft row in every content table.
const fixtures = {
  programs: `insert into public.programs (slug, title, summary, status) values
    ('live', 'Live', 'Summary', 'published'), ('hidden', 'Hidden', '', 'draft')`,
  events: `insert into public.events
    (slug, title, description, starts_at, ends_at, venue, accessibility_contact, status) values
    ('live', 'Live', 'Text', '2027-01-10T18:00Z', '2027-01-10T19:00Z', 'Room', 'Contact', 'published'),
    ('hidden', 'Hidden', '', '2027-01-10T18:00Z', '2027-01-10T19:00Z', null, null, 'draft')`,
  people: `insert into public.people (slug, name, consent_confirmed_at, status) values
    ('live', 'Live', now(), 'published'), ('hidden', 'Hidden', null, 'draft')`,
  partners: `insert into public.partners (slug, name, approved_at, status) values
    ('live', 'Live', now(), 'published'), ('hidden', 'Hidden', null, 'draft')`,
  pages: `insert into public.pages (slug, title, body, status) values
    ('live', 'Live', 'Text', 'published'), ('hidden', 'Hidden', '', 'draft')`,
};
type ContentTable = keyof typeof fixtures;
const contentTables = Object.keys(fixtures) as ContentTable[];
const label: Record<ContentTable, string> = {
  programs: "title",
  events: "title",
  people: "name",
  partners: "name",
  pages: "title",
};

const managers: Record<ContentTable, StaffRole[]> = {
  programs: ["events_editor", "publishing_lead", "administrator"],
  events: ["events_editor", "publishing_lead", "administrator"],
  people: ["publishing_lead", "administrator"],
  partners: ["publishing_lead", "administrator"],
  pages: ["publishing_lead", "administrator"],
};

const insertDraft: Record<ContentTable, string> = {
  programs: "insert into public.programs (slug, title) values ('new', 'New')",
  events: `insert into public.events (slug, title, starts_at, ends_at)
    values ('new', 'New', '2027-02-01T18:00Z', '2027-02-01T19:00Z')`,
  people: "insert into public.people (slug, name) values ('new', 'New')",
  partners: "insert into public.partners (slug, name) values ('new', 'New')",
  pages: "insert into public.pages (slug, title) values ('new', 'New')",
};

const slugs = (actor: Actor, table: ContentTable, options?: { mfa: boolean }) =>
  as(db, actor, async (tx) => {
    const { rows } = await tx.query<{ slug: string }>(`select slug from public.${table} order by slug`);
    return rows.map((row) => row.slug);
  }, options);

const affected = (actor: Actor, sql: string, options?: { mfa: boolean }) =>
  as(db, actor, async (tx) => (await tx.query(sql)).affectedRows, options);

beforeAll(async () => {
  db = await createDatabase();
  for (const sql of Object.values(fixtures)) await db.exec(sql);
});
afterAll(() => db.close());

describe("every table", () => {
  it("has row level security enabled", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select relname from pg_class where relnamespace = 'public'::regnamespace
       and relkind = 'r' and not relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });
});

describe.each(contentTables)("%s", (table) => {
  it.each<Actor>(["anon", "no_role", "deactivated"])("shows %s published items only", async (actor) => {
    expect(await slugs(actor, table)).toEqual(["live"]);
  });

  it("refuses all changes from the public", async () => {
    await expect(affected("anon", insertDraft[table])).rejects.toThrow(/permission denied/);
    await expect(affected("anon", `update public.${table} set ${label[table]} = 'x'`)).rejects.toThrow(/permission denied/);
    await expect(affected("anon", `delete from public.${table}`)).rejects.toThrow(/permission denied/);
  });

  it.each(staffRoles)("gives %s exactly the access of that role", async (role) => {
    const update = `update public.${table} set ${label[table]} = 'x'`;
    if (managers[table].includes(role)) {
      expect(await slugs(role, table)).toEqual(["hidden", "live"]);
      expect(await affected(role, insertDraft[table])).toBe(1);
      expect(await affected(role, update)).toBe(2);
      expect(await affected(role, `delete from public.${table}`)).toBe(2);
    } else {
      expect(await slugs(role, table)).toEqual(["live"]);
      await expect(affected(role, insertDraft[table])).rejects.toThrow(/row-level security/);
      expect(await affected(role, update)).toBe(0);
      expect(await affected(role, `delete from public.${table}`)).toBe(0);
    }
  });

  it("requires MFA, even for an administrator", async () => {
    expect(await slugs("administrator", table, { mfa: false })).toEqual(["live"]);
    await expect(affected("administrator", insertDraft[table], { mfa: false })).rejects.toThrow(/row-level security/);
  });
});

describe("accounts and roles", () => {
  const grant = (user: string, role: StaffRole) =>
    `insert into public.staff_roles (user_id, role) values ('${user}', '${role}')`;

  it("are invisible to the public", async () => {
    for (const table of ["profiles", "staff_roles", "audit_log"]) {
      await expect(affected("anon", `select * from public.${table}`)).rejects.toThrow(/permission denied/);
    }
  });

  it.each(staffRoles)("%s cannot change their own role", async (role) => {
    const other = role === "archive_curator" ? "journal_editor" : "archive_curator";
    await expect(affected(role, grant(userIds[role], other))).rejects.toThrow();
    expect(await affected(role, `delete from public.staff_roles where user_id = '${userIds[role]}'`)).toBe(0);
    await expect(affected(role, "update public.staff_roles set role = 'administrator'")).rejects.toThrow(/permission denied/);
  });

  it("the trigger blocks self-changes even without the policies", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ sub: userIds.no_role, aal: "aal2" }),
        ]);
        await tx.exec(grant(userIds.no_role, "administrator"));
      }),
    ).rejects.toThrow(/cannot change your own role/);
  });

  it.each(staffRoles.filter((r) => r !== "administrator"))("%s cannot manage other accounts", async (role) => {
    await expect(affected(role, grant(userIds.no_role, "events_editor"))).rejects.toThrow(/row-level security/);
    expect(await affected(role, `delete from public.staff_roles where user_id = '${userIds.administrator}'`)).toBe(0);
    expect(await affected(role, `update public.profiles set is_active = false where id = '${userIds.administrator}'`)).toBe(0);
    expect(await as(db, role, async (tx) => (await tx.query("select id from public.profiles")).rows)).toHaveLength(1);
  });

  it("the administrator manages other accounts, with MFA", async () => {
    expect(await affected("administrator", grant(userIds.no_role, "events_editor"))).toBe(1);
    expect(await affected("administrator", `update public.profiles set is_active = false where id = '${userIds.no_role}'`)).toBe(1);
    await expect(affected("administrator", grant(userIds.no_role, "events_editor"), { mfa: false })).rejects.toThrow();
  });

  it("a deactivated account cannot reactivate itself", async () => {
    await expect(
      affected("deactivated", `update public.profiles set is_active = true where id = '${userIds.deactivated}'`),
    ).rejects.toThrow(/cannot change this account status/);
  });

  it("staff can edit their own display name", async () => {
    expect(await affected("events_editor", "update public.profiles set display_name = 'Test'")).toBe(1);
  });
});

describe("site settings", () => {
  const update = "update public.site_settings set contact_email = 'a@example.test'";
  it("can be read by everyone and changed only by the responsible roles", async () => {
    expect(await as(db, "anon", async (tx) => (await tx.query("select * from public.site_settings")).rows)).toHaveLength(1);
    await expect(affected("anon", update)).rejects.toThrow(/permission denied/);
    for (const role of staffRoles) {
      const allowed = role === "publishing_lead" || role === "administrator";
      expect(await affected(role, update), role).toBe(allowed ? 1 : 0);
    }
  });
});

describe("public media files", () => {
  const add = "insert into storage.objects (bucket_id, name) values ('public-media', 'a.webp')";
  it("can be added only by content staff", async () => {
    for (const actor of ["anon", "no_role", "archive_curator", "journal_editor"] as const) {
      await expect(affected(actor, add), actor).rejects.toThrow(/row-level security/);
    }
    for (const actor of ["events_editor", "publishing_lead", "administrator"] as const) {
      expect(await affected(actor, add), actor).toBe(1);
    }
  });
});

describe("audit log", () => {
  it("records who changed what, and only the changed fields", async () => {
    const row = await as(db, "administrator", async (tx) => {
      await tx.exec("update public.programs set title = 'Renamed' where slug = 'live'");
      return (await tx.query("select * from public.audit_log order by id desc limit 1")).rows[0];
    });
    expect(row).toMatchObject({
      actor_id: userIds.administrator,
      action: "update",
      table_name: "programs",
      old_values: { title: "Live" },
      new_values: { title: "Renamed" },
    });
  });

  it("is read by the administrator only and changed by nobody", async () => {
    for (const role of staffRoles) {
      const count = await as(db, role, async (tx) => (await tx.query("select id from public.audit_log")).rows.length);
      if (role === "administrator") expect(count).toBeGreaterThan(0);
      else expect(count, role).toBe(0);
      await expect(affected(role, "delete from public.audit_log")).rejects.toThrow(/permission denied/);
      await expect(affected(role, "update public.audit_log set action = 'insert'")).rejects.toThrow(/permission denied/);
    }
  });
});
