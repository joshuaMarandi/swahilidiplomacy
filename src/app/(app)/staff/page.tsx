import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusChip, formatDate } from "@/components/staff/value";
import { moduleText, text } from "@/i18n";
import { sessionClient } from "@/lib/supabase/server";
import { moduleList } from "@/staff/modules";
import { allowed, getStaff } from "@/staff/session";
import type { Row } from "@/staff/values";

type Card = { label: string; href: string; count: number };

export default async function Dashboard() {
  const staff = await getStaff();
  const mine = moduleList.filter((config) => allowed(staff, config));
  const has = (key: string) => mine.some((config) => config.key === key);
  const supabase = await sessionClient();
  const today = new Date().toISOString();

  const count = async (table: string, narrow: (query: ReturnType<typeof start>) => ReturnType<typeof start>) => {
    const { count: total, error } = await narrow(start(table));
    if (error) throw new Error(`Dashboard could not be loaded: ${error.message}`);
    return total ?? 0;
  };
  const start = (table: string) => supabase.from(table).select("id", { count: "exact", head: true });

  const cards: Promise<Card>[] = [];
  const add = (label: string, href: string, total: number | Promise<number>) =>
    cards.push(Promise.resolve(total).then((value) => ({ label, href, count: value })));
  if (has("submissions")) add(text.dashboard.newMessages, "/staff/submissions?status=new", staff.counts.submissions);
  if (has("contributions")) add(text.dashboard.newContributions, "/staff/contributions?status=received", staff.counts.contributions);
  if (has("events")) add(text.dashboard.upcoming, `/staff/events?status=published&from=${today.slice(0, 10)}`, count("events", (q) => q.eq("status", "published").gte("starts_at", today.slice(0, 10))));
  if (has("records")) add(text.dashboard.publishedRecords, "/staff/records?status=published", count("archive_records", (q) => q.eq("status", "published")));

  const content = mine.filter(({ publish }) => publish);
  const recent = Promise.all(
    content.map(async (config) => {
      const { data, error } = await supabase
        .from(config.table).select(`id, status, updated_at, name:${config.title}`).order("updated_at", { ascending: false }).limit(6);
      if (error) throw new Error(`Dashboard could not be loaded: ${error.message}`);
      return (data as unknown as Row[]).map((row): Row => ({ ...row, module: config.key }));
    }),
  ).then((lists) => lists.flat().sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 8));
  const drafts = Promise.all(
    content.map(async (config) => ({ config, total: await count(config.table, (q) => q.eq("status", "draft")) })),
  );
  const [summary, latest, waiting] = await Promise.all([Promise.all(cards), recent, drafts]);

  if (mine.length === 0) {
    return (
      <p className="rounded-lg border bg-card px-6 py-14 text-center">
        {staff.roles.includes("journal_editor") ? text.dashboard.journalSoon : text.dashboard.noRole}
      </p>
    );
  }
  const attention = [
    ...summary.filter(({ href }) => /status=(new|received)$/.test(href)),
    ...waiting.map(({ config, total }) => ({
      label: `${text.dashboard.drafts}: ${moduleText(config.key).title}`, href: `/staff/${config.key}?status=draft`, count: total,
    })),
  ].filter((item) => item.count > 0);

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summary.map(({ label, href, count: total }) => (
          <li key={href}>
            <Link href={href} className="block rounded-lg border bg-card p-5 hover:border-gold">
              <span className="block text-3xl font-semibold text-strong">{total}</span>
              <span className="text-muted-foreground">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="attention" className="rounded-lg border bg-card">
          <h2 id="attention" className="border-b px-5 py-4 text-base">{text.dashboard.attention}</h2>
          {attention.length === 0 && <p className="px-5 py-6 text-muted-foreground">{text.dashboard.allClear}</p>}
          <ul className="divide-y">
            {attention.map(({ label, href, count: total }) => (
              <li key={href}>
                <Link href={href} className="flex min-h-13 items-center justify-between gap-3 px-5 py-3 hover:bg-accent/60">
                  {label}
                  <span className="flex items-center gap-2 font-semibold">{total}<ChevronRight aria-hidden="true" className="size-4" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="recent" className="rounded-lg border bg-card">
          <h2 id="recent" className="border-b px-5 py-4 text-base">{text.dashboard.recent}</h2>
          {latest.length === 0 && <p className="px-5 py-6 text-muted-foreground">{text.dashboard.nothingRecent}</p>}
          <ul className="divide-y">
            {latest.map((row) => (
              <li key={String(row.id)}>
                <Link href={`/staff/${row.module}/${row.id}`} scroll={false} className="flex min-h-13 items-center justify-between gap-3 px-5 py-3 hover:bg-accent/60">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-strong">{String(row.name)}</span>
                    <span className="text-sm text-muted-foreground">
                      {moduleText(String(row.module)).title}, <time suppressHydrationWarning dateTime={String(row.updated_at)}>{formatDate(row.updated_at)}</time>
                    </span>
                  </span>
                  <StatusChip value={String(row.status)} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
