import africa from "@/components/baobab/africa.json";
import { collections } from "@/lib/site";

export const roleNames = ["archive_curator", "journal_editor", "events_editor", "publishing_lead", "administrator"] as const;
export type Role = (typeof roleNames)[number];

export type FieldType =
  | "text" | "slug" | "textarea" | "markdown" | "number" | "switch" | "select" | "tags"
  | "datetime" | "image" | "url" | "email" | "confirm";

export type Field = {
  name: string;
  type: FieldType;
  required?: boolean;
  max?: number;
  /** Values with a label in the dictionary, or loaded from the database. */
  options?: readonly string[] | "programs" | "countries" | "time_zones";
  /** Starts a titled group in the form. */
  group?: string;
  half?: boolean;
};

export type Column = {
  key: string;
  kind?: "text" | "status" | "date" | "option" | "tags" | "yes_no" | "code";
  /** Also shown on phones. */
  phone?: boolean;
  sortable?: boolean;
};

export type ModuleConfig = {
  key: string;
  /** Database table, or a function returning rows. */
  table: string;
  source?: "table" | "function";
  group: "website" | "archive" | "people" | "system";
  icon: "layers" | "calendar" | "users" | "handshake" | "file" | "inbox" | "key" | "history" | "landmark" | "gift" | "frame";
  roles: readonly Role[];
  /** The column that names a record. */
  title: string;
  select?: string;
  search: readonly string[];
  order: { column: string; ascending: boolean };
  dateField?: string;
  /** The column behind the status pills. */
  statusField?: string;
  statuses?: readonly string[];
  filters?: readonly { key: string; options: readonly string[] }[];
  columns: readonly Column[];
  /** Fields shown in the record view that are not in the form. */
  view?: readonly Column[];
  fields: readonly Field[];
  create?: boolean;
  edit?: boolean;
  delete?: boolean;
  /** Has draft and published states and a preview. */
  publish?: boolean;
  publicPath?: string;
  count?: "submissions" | "contributions";
};

const publishStatuses = ["draft", "published"] as const;
const content = {
  source: "table",
  statusField: "status",
  statuses: publishStatuses,
  create: true,
  edit: true,
  delete: true,
  publish: true,
  dateField: "updated_at",
} as const;
const image: Field = { name: "image_path", type: "image", group: "image" };
const imageAlt: Field = { name: "image_alt", type: "text", max: 300 };
const order: Field = { name: "sort_order", type: "number", half: true };
const slug: Field = { name: "slug", type: "slug", required: true, max: 100 };

export const collectionKeys = collections.map(({ swahili }) => swahili.toLowerCase());
export const formats = ["story", "audio", "video", "photograph", "recipe", "object", "document"] as const;
const consent = ["not_recorded", "granted", "refused"] as const;
const contentRoles = ["events_editor", "publishing_lead", "administrator"] as const;
const leadRoles = ["publishing_lead", "administrator"] as const;
const archiveRoles = ["archive_curator", "publishing_lead", "administrator"] as const;

export const modules = {
  submissions: {
    key: "submissions",
    table: "submissions",
    group: "people",
    icon: "inbox",
    roles: ["events_editor", "publishing_lead", "administrator", "archive_curator"],
    title: "name",
    search: ["name", "email", "organisation", "message"],
    order: { column: "created_at", ascending: false },
    dateField: "created_at",
    statusField: "state",
    statuses: ["new", "in_progress", "done", "spam"],
    filters: [
      { key: "kind", options: ["join", "contact", "partner", "takedown"] },
      { key: "newsletter", options: ["true", "false"] },
    ],
    columns: [
      { key: "name", phone: true, sortable: true },
      { key: "kind", kind: "option", phone: true },
      { key: "email" },
      { key: "newsletter", kind: "yes_no" },
      { key: "state", kind: "status", phone: true },
      { key: "created_at", kind: "date", sortable: true },
    ],
    view: [
      { key: "kind", kind: "option" },
      { key: "name" },
      { key: "email" },
      { key: "organisation" },
      { key: "interests", kind: "tags" },
      { key: "accessibility_needs" },
      { key: "about_item" },
      { key: "message" },
      { key: "newsletter", kind: "yes_no" },
      { key: "created_at", kind: "date" },
      { key: "confirmation_sent_at", kind: "date" },
    ],
    fields: [{ name: "staff_notes", type: "textarea" }],
    edit: true,
    delete: true,
    count: "submissions",
  },
  programs: {
    ...content,
    key: "programs",
    table: "programs",
    group: "website",
    icon: "layers",
    roles: contentRoles,
    title: "title",
    search: ["title", "swahili_title", "summary"],
    order: { column: "sort_order", ascending: true },
    filters: [{ key: "is_featured", options: ["true", "false"] }],
    columns: [
      { key: "title", phone: true, sortable: true },
      { key: "swahili_title" },
      { key: "is_featured", kind: "yes_no" },
      { key: "status", kind: "status", phone: true },
      { key: "updated_at", kind: "date", sortable: true },
    ],
    fields: [
      { name: "title", type: "text", required: true, max: 160 },
      slug,
      { name: "swahili_title", type: "text", max: 160 },
      { name: "summary", type: "textarea", max: 400 },
      { name: "body", type: "markdown" },
      image,
      imageAlt,
      { name: "is_featured", type: "switch", half: true, group: "display" },
      order,
    ],
    publicPath: "/programs",
  },
  events: {
    ...content,
    key: "events",
    table: "events",
    group: "website",
    icon: "calendar",
    roles: contentRoles,
    title: "title",
    select: "*, program:programs(title)",
    search: ["title", "description", "venue"],
    order: { column: "starts_at", ascending: false },
    dateField: "starts_at",
    filters: [{ key: "state", options: ["scheduled", "postponed", "cancelled"] }],
    columns: [
      { key: "title", phone: true, sortable: true },
      { key: "starts_at", kind: "date", phone: true, sortable: true },
      { key: "program" },
      { key: "state", kind: "option" },
      { key: "status", kind: "status", phone: true },
    ],
    fields: [
      { name: "title", type: "text", required: true, max: 160 },
      slug,
      { name: "description", type: "markdown" },
      { name: "program_id", type: "select", options: "programs" },
      { name: "starts_at", type: "datetime", required: true, half: true, group: "when_and_where" },
      { name: "ends_at", type: "datetime", required: true, half: true },
      { name: "time_zone", type: "select", options: "time_zones", required: true },
      { name: "venue", type: "text", max: 300 },
      { name: "online_url", type: "url" },
      { name: "accessibility_contact", type: "text", max: 300 },
      { name: "rsvp_url", type: "url" },
      { name: "state", type: "select", options: ["scheduled", "postponed", "cancelled"], required: true },
      image,
      imageAlt,
      { name: "recap", type: "markdown", group: "afterwards" },
    ],
    publicPath: "/events",
  },
  people: {
    ...content,
    key: "people",
    table: "people",
    group: "website",
    icon: "users",
    roles: leadRoles,
    title: "name",
    search: ["name", "role_title", "bio"],
    order: { column: "sort_order", ascending: true },
    columns: [
      { key: "name", phone: true, sortable: true },
      { key: "role_title", phone: true },
      { key: "status", kind: "status", phone: true },
      { key: "updated_at", kind: "date", sortable: true },
    ],
    fields: [
      { name: "name", type: "text", required: true, max: 160 },
      slug,
      { name: "role_title", type: "text", max: 160 },
      { name: "bio", type: "textarea", max: 2000 },
      { name: "consent_confirmed_at", type: "confirm" },
      image,
      imageAlt,
      order,
    ],
  },
  partners: {
    ...content,
    key: "partners",
    table: "partners",
    group: "website",
    icon: "handshake",
    roles: leadRoles,
    title: "name",
    search: ["name", "description"],
    order: { column: "sort_order", ascending: true },
    columns: [
      { key: "name", phone: true, sortable: true },
      { key: "website_url" },
      { key: "status", kind: "status", phone: true },
      { key: "updated_at", kind: "date", sortable: true },
    ],
    fields: [
      { name: "name", type: "text", required: true, max: 160 },
      slug,
      { name: "description", type: "textarea", max: 2000 },
      { name: "website_url", type: "url" },
      { name: "approved_at", type: "confirm" },
      image,
      imageAlt,
      order,
    ],
  },
  pages: {
    ...content,
    key: "pages",
    table: "pages",
    group: "website",
    icon: "file",
    roles: leadRoles,
    title: "title",
    search: ["title", "summary", "body"],
    order: { column: "sort_order", ascending: true },
    filters: [{ key: "kind", options: ["page", "policy"] }],
    columns: [
      { key: "title", phone: true, sortable: true },
      { key: "kind", kind: "option" },
      { key: "status", kind: "status", phone: true },
      { key: "updated_at", kind: "date", sortable: true },
    ],
    fields: [
      { name: "title", type: "text", required: true, max: 160 },
      slug,
      { name: "kind", type: "select", options: ["page", "policy"], required: true, half: true },
      order,
      { name: "summary", type: "textarea", max: 400 },
      { name: "body", type: "markdown" },
    ],
  },
  contributions: {
    key: "contributions",
    table: "contributions",
    group: "archive",
    icon: "gift",
    roles: archiveRoles,
    title: "title",
    search: ["title", "description", "display_name", "contact_name"],
    order: { column: "created_at", ascending: false },
    dateField: "created_at",
    statusField: "state",
    statuses: ["received", "in_review", "needs_clarification", "approved", "published", "rejected", "withdrawn", "restricted"],
    filters: [{ key: "ownership", options: ["mine", "with_permission", "community", "unsure"] }],
    columns: [
      { key: "title", phone: true, sortable: true },
      { key: "display_name" },
      { key: "ownership", kind: "option" },
      { key: "state", kind: "status", phone: true },
      { key: "created_at", kind: "date", phone: true, sortable: true },
    ],
    view: [
      { key: "title" },
      { key: "display_name" },
      { key: "contact_name" },
      { key: "contact_email" },
      { key: "description" },
      { key: "language" },
      { key: "translation" },
      { key: "origin" },
      { key: "ownership", kind: "option" },
      { key: "ownership_note" },
      { key: "allows_recording", kind: "yes_no" },
      { key: "allows_display", kind: "yes_no" },
      { key: "allows_reuse", kind: "yes_no" },
      { key: "allows_translation", kind: "yes_no" },
      { key: "access_preference", kind: "option" },
      { key: "created_at", kind: "date" },
      { key: "confirmation_sent_at", kind: "date" },
    ],
    fields: [{ name: "staff_notes", type: "textarea" }],
    edit: true,
    delete: true,
    count: "contributions",
  },
  records: {
    ...content,
    key: "records",
    table: "archive_records",
    group: "archive",
    icon: "landmark",
    roles: archiveRoles,
    title: "title",
    search: ["search_text"],
    order: { column: "code", ascending: false },
    filters: [
      { key: "collection", options: collectionKeys },
      { key: "format", options: formats },
    ],
    columns: [
      { key: "code", kind: "code", phone: true, sortable: true },
      { key: "title", phone: true, sortable: true },
      { key: "collection", kind: "option" },
      { key: "format", kind: "option" },
      { key: "status", kind: "status", phone: true },
      { key: "updated_at", kind: "date", sortable: true },
    ],
    view: [{ key: "code", kind: "code" }],
    fields: [
      { name: "title", type: "text", required: true, max: 200 },
      slug,
      { name: "collection", type: "select", options: collectionKeys, required: true, half: true },
      { name: "format", type: "select", options: formats, required: true, half: true },
      { name: "summary", type: "textarea", max: 600 },
      { name: "cultural_context", type: "markdown" },
      { name: "languages", type: "tags" },
      { name: "transcript", type: "markdown" },
      { name: "translation", type: "markdown" },
      { name: "tags", type: "tags" },
      { name: "origin", type: "text", max: 200, half: true },
      { name: "origin_country", type: "select", options: "countries", half: true },
      { name: "record_date", type: "text", max: 100 },
      { name: "related_codes", type: "tags" },
      { name: "credit", type: "text", max: 200, group: "credit_and_rights" },
      { name: "rights_statement", type: "textarea", max: 1000 },
      { name: "access_statement", type: "textarea", max: 1000 },
      { name: "citation", type: "textarea", max: 1000 },
      { name: "contact", type: "textarea", max: 500, group: "private" },
      { name: "consent_recording", type: "select", options: consent, required: true, half: true },
      { name: "consent_display", type: "select", options: consent, required: true, half: true },
      { name: "consent_reuse", type: "select", options: consent, required: true, half: true },
      { name: "consent_translation", type: "select", options: consent, required: true, half: true },
      { name: "permission_evidence", type: "textarea", max: 5000 },
      { name: "is_collective", type: "switch" },
      { name: "community_authority", type: "textarea", max: 5000 },
      { name: "reviewer_notes", type: "textarea", max: 10000 },
    ],
    publicPath: "/archive",
  },
  exhibitions: {
    ...content,
    key: "exhibitions",
    table: "archive_exhibitions",
    group: "archive",
    icon: "frame",
    roles: archiveRoles,
    title: "title",
    search: ["title", "summary"],
    order: { column: "sort_order", ascending: true },
    columns: [
      { key: "title", phone: true, sortable: true },
      { key: "record_codes", kind: "tags" },
      { key: "status", kind: "status", phone: true },
      { key: "updated_at", kind: "date", sortable: true },
    ],
    fields: [
      { name: "title", type: "text", required: true, max: 160 },
      slug,
      { name: "summary", type: "textarea", max: 400 },
      { name: "body", type: "markdown" },
      { name: "record_codes", type: "tags" },
      order,
    ],
    publicPath: "/archive/exhibitions",
  },
  users: {
    key: "users",
    table: "list_staff",
    source: "function",
    group: "system",
    icon: "key",
    roles: ["administrator"],
    title: "display_name",
    search: ["display_name", "email"],
    order: { column: "created_at", ascending: true },
    filters: [{ key: "is_active", options: ["true", "false"] }],
    columns: [
      { key: "display_name", phone: true, sortable: true },
      { key: "email", phone: true, sortable: true },
      { key: "roles", kind: "tags" },
      { key: "is_active", kind: "yes_no", phone: true },
      { key: "last_sign_in_at", kind: "date", sortable: true },
    ],
    view: [
      { key: "email" },
      { key: "last_sign_in_at", kind: "date" },
    ],
    fields: [
      { name: "display_name", type: "text", required: true, max: 120 },
      { name: "email", type: "email", required: true },
      { name: "roles", type: "tags", options: roleNames },
      { name: "is_active", type: "switch" },
    ],
    create: true,
    edit: true,
  },
  audit: {
    key: "audit",
    table: "audit_log",
    group: "system",
    icon: "history",
    roles: ["administrator"],
    title: "table_name",
    search: ["table_name", "record_id"],
    order: { column: "id", ascending: false },
    dateField: "occurred_at",
    filters: [{ key: "action", options: ["insert", "update", "delete"] }],
    columns: [
      { key: "table_name", kind: "option", phone: true },
      { key: "action", kind: "option", phone: true },
      { key: "record_id", kind: "code" },
      { key: "occurred_at", kind: "date", phone: true, sortable: true },
    ],
    view: [
      { key: "table_name", kind: "option" },
      { key: "action", kind: "option" },
      { key: "record_id", kind: "code" },
      { key: "actor_id", kind: "code" },
      { key: "occurred_at", kind: "date" },
      { key: "old_values", kind: "code" },
      { key: "new_values", kind: "code" },
    ],
    fields: [],
  },
} as const satisfies Record<string, ModuleConfig>;

export type ModuleKey = keyof typeof modules;
export const moduleList: ModuleConfig[] = Object.values(modules);
export const menuGroups = ["people", "website", "archive", "system"] as const;

export const countryNames: Record<string, string> = Object.fromEntries(
  africa.countries.map(({ id, name }) => [id, name]),
);

export const timeZones = [
  "America/Los_Angeles", "America/Denver", "America/Chicago", "America/New_York", "UTC", "Europe/London",
  "Africa/Lagos", "Africa/Cairo", "Africa/Johannesburg", "Africa/Nairobi", "Africa/Dar_es_Salaam", "Asia/Dubai",
];

/** Where a contribution can go next. The database enforces the same rules. */
export const nextStates: Record<string, readonly string[]> = {
  received: ["in_review", "rejected", "withdrawn"],
  in_review: ["approved", "needs_clarification", "restricted", "rejected", "withdrawn"],
  needs_clarification: ["in_review", "restricted", "rejected", "withdrawn"],
  approved: ["in_review", "restricted", "withdrawn"],
  published: ["approved", "restricted", "withdrawn"],
  rejected: ["in_review"],
  withdrawn: ["in_review"],
  restricted: ["in_review"],
};
