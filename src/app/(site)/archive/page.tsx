import Link from "next/link";
import { PageIntro } from "@/components/site/page-intro";
import { Band, EmptyState, Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ContributeButton, formatLabels, RecordCards } from "@/components/views/archive-views";
import { ARCHIVE_PAGE, getExhibitions, getFacets, searchArchive, type ArchiveSearch } from "@/lib/archive";
import { collections, pageMetadata } from "@/lib/site";

const lead = "Every culture has a story. The Pamoja Digital Cultural Archive keeps and shares them, with permission.";
export const metadata = pageMetadata("Archive", lead, "/archive");

function readSearch(raw: Record<string, string | string[] | undefined>): ArchiveSearch {
  const one = (key: string) => (typeof raw[key] === "string" ? raw[key].slice(0, 200) : "");
  const known = (value: string, list: string[]) => (list.includes(value) ? value : "");
  return {
    q: one("q"),
    collection: known(one("collection"), collections.map(({ swahili }) => swahili.toLowerCase())),
    format: known(one("format"), Object.keys(formatLabels)),
    language: one("language"),
    topic: one("topic"),
    origin: one("origin"),
    page: Math.min(Math.max(Math.trunc(Number(one("page"))) || 1, 1), 10_000),
  };
}

function Choice({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) {
  if (options.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name} className="text-base">{label}</Label>
      <NativeSelect id={name} name={name} defaultValue={value} key={value}>
        <NativeSelectOption value="">Any</NativeSelectOption>
        {options.map(([key, text]) => <NativeSelectOption key={key} value={key}>{text}</NativeSelectOption>)}
      </NativeSelect>
    </div>
  );
}

export default async function ArchivePage({ searchParams }: PageProps<"/archive">) {
  const search = readSearch(await searchParams);
  const [{ records, count }, facets, exhibitions] = await Promise.all([searchArchive(search), getFacets(), getExhibitions()]);
  const filters = Object.entries(search).filter(([key, value]) => key !== "page" && value) as [string, string][];
  const filtered = filters.length > 0;
  const empty = !filtered && count === 0;
  const pages = Math.ceil(count / ARCHIVE_PAGE);
  const pageHref = (page: number) => `/archive?${new URLSearchParams([...filters, ["page", String(page)]])}#results`;
  const same = (list: string[]): [string, string][] => list.map((item) => [item, item]);

  return (
    <>
      <PageIntro title="Pamoja Digital Cultural Archive" lead={lead} />

      {!empty && (
        <Band aria-labelledby="results">
          <form role="search" action="/archive#results" className="panel panel-feature space-y-5">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1 basis-64 space-y-1.5">
                <Label htmlFor="q" className="text-base">Search the archive</Label>
                <Input id="q" name="q" type="search" defaultValue={search.q} maxLength={200} />
              </div>
              <Button type="submit">Search</Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Choice name="collection" label="Collection" value={search.collection} options={collections.map(({ swahili, english }) => [swahili.toLowerCase(), `${swahili} (${english.toLowerCase()})`])} />
              <Choice name="format" label="Format" value={search.format} options={Object.entries(formatLabels)} />
              <Choice name="language" label="Language" value={search.language} options={same(facets.languages)} />
              <Choice name="topic" label="Topic" value={search.topic} options={same(facets.topics)} />
              <Choice name="origin" label="Origin" value={search.origin} options={same(facets.origins)} />
            </div>
          </form>
          <div className="mt-10 flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="results" className="text-2xl">{count === 1 ? "1 record" : `${count} records`}</h2>
            {filtered && <Link href="/archive" className="underline underline-offset-4">Clear search and filters</Link>}
          </div>
          <div className="mt-6">
            {records.length > 0 ? <RecordCards records={records} /> : (
              <EmptyState>Nothing matches. Try fewer words or another filter.</EmptyState>
            )}
          </div>
          {pages > 1 && (
            <nav aria-label="Pages of results" className="mt-10 flex items-center justify-center gap-4">
              {search.page > 1 && <Button asChild variant="outline"><Link href={pageHref(search.page - 1)}>Previous</Link></Button>}
              <span>Page {search.page} of {pages}</span>
              {search.page < pages && <Button asChild variant="outline"><Link href={pageHref(search.page + 1)}>Next</Link></Button>}
            </nav>
          )}
        </Band>
      )}

      <Section id="collections" title="Eight collections">
        <ul className="grid grid-cols-2 gap-4.5 lg:grid-cols-4">
          {collections.map(({ swahili, english }) => (
            <li key={swahili} className={`panel px-5 py-6 text-center ${empty ? "" : "panel-link"}`}>
              <span lang="sw" className="block text-[1.1875rem] font-semibold text-strong">
                {empty ? swahili : (
                  <Link href={`/archive?collection=${swahili.toLowerCase()}#results`} className="after:absolute after:inset-0">{swahili}</Link>
                )}
              </span>
              <span className="text-base text-muted-foreground">{english}</span>
            </li>
          ))}
        </ul>
      </Section>

      {exhibitions.length > 0 && (
        <Section id="exhibitions" title="Exhibitions">
          <p className="text-center"><Button asChild variant="outline"><Link href="/archive/exhibitions">See the exhibitions</Link></Button></p>
        </Section>
      )}

      <Section id="contribute" title="Contributing">
        <EmptyState
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <ContributeButton />
              <Button asChild variant="outline">
                <Link href="/policies/cultural-permissions">How we handle permission</Link>
              </Button>
            </div>
          }
        >
          {empty
            ? "The archive has no records yet. The first ones will come from people like you."
            : "Do you have a story, a recipe, a song or a photograph you would like to share?"}{" "}
          Nothing is published without review and your agreement.
        </EmptyState>
      </Section>
    </>
  );
}
