import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageIntro } from "@/components/site/page-intro";
import { Prose } from "@/components/site/prose";
import { EmptyState, Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { citation, type ArchiveRecord, type Exhibition, type RecordCard, type RecordFile } from "@/lib/archive";
import { collections } from "@/lib/site";

export const formatLabels: Record<string, string> = {
  story: "Story", audio: "Audio", video: "Video", photograph: "Photograph", recipe: "Recipe", object: "Object", document: "Document",
};

export const collectionOf = (key: string) => collections.find(({ swahili }) => swahili.toLowerCase() === key)!;

export function RecordCards({ records, headingLevel: Heading = "h3" }: { records: RecordCard[]; headingLevel?: "h2" | "h3" }) {
  return (
    <ul className="grid gap-4.5 sm:grid-cols-2 lg:grid-cols-3">
      {records.map((record) => (
        <li key={record.code} className="panel panel-link flex flex-col px-6.5 py-7">
          <p className="dot-label">
            <span><span lang="sw">{collectionOf(record.collection).swahili}</span>, {formatLabels[record.format]}</span>
          </p>
          <Heading className="mt-4 text-[1.1875rem]">
            <Link href={`/archive/${record.slug}`} className="after:absolute after:inset-0">{record.title}</Link>
          </Heading>
          <p className="mt-3 line-clamp-4 text-base text-muted-foreground">{record.summary}</p>
          <p className="mt-auto flex items-center justify-between gap-3 pt-5 text-base">
            {record.credit}
            <ArrowRight aria-hidden="true" className="card-arrow size-5 flex-none" />
          </p>
        </li>
      ))}
    </ul>
  );
}

function Media({ file, base }: { file: RecordFile; base: string }) {
  const source = `${base}/${file.id}`;
  const kind = file.mime_type.split("/")[0];
  const label = file.alt_text ?? "";
  return (
    <figure className="panel overflow-hidden">
      {kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element -- the address changes on every visit and must not be copied
        <img src={source} alt={label} className="mx-auto max-h-[70svh] w-auto" />
      )}
      {kind === "audio" && <audio controls preload="none" src={source} aria-label={label} className="w-full p-4" />}
      {kind === "video" && <video controls preload="metadata" src={source} aria-label={label} className="max-h-[70svh] w-full bg-black" />}
      {file.mime_type === "application/pdf" && (
        <p className="p-5"><a href={source} className="underline underline-offset-4">{label} (PDF)</a></p>
      )}
      {(file.caption || kind === "audio" || kind === "video") && (
        <figcaption className="border-t px-5 py-3 text-base text-muted-foreground">{file.caption || label}</figcaption>
      )}
    </figure>
  );
}

export function RecordPageView({ record, files, related, fileBase = "/archive/files" }: {
  record: ArchiveRecord;
  files: RecordFile[];
  related: RecordCard[];
  fileBase?: string;
}) {
  const collection = collectionOf(record.collection);
  const details: [string, React.ReactNode][] = [
    ["Archive number", record.code],
    ["Collection", <Link key="c" href={`/archive?collection=${record.collection}`} className="underline underline-offset-4"><span lang="sw">{collection.swahili}</span> ({collection.english.toLowerCase()})</Link>],
    ["Format", formatLabels[record.format]],
    ["Languages", record.languages.join(", ")],
    ["Date", record.record_date],
    ["Origin", record.origin],
    ["Shared by", record.credit],
    ["Topics", record.tags.length > 0 && (
      <ul key="t" className="flex flex-wrap gap-x-3">
        {record.tags.map((tag) => <li key={tag}><Link href={`/archive?topic=${encodeURIComponent(tag)}`} className="underline underline-offset-4">{tag}</Link></li>)}
      </ul>
    )],
    ["Rights", record.rights_statement],
    ["Access", record.access_statement],
  ];
  const texts = [
    { id: "context", title: "Cultural context", body: record.cultural_context },
    { id: "transcript", title: record.format === "audio" || record.format === "video" ? "Transcript" : "Full text", body: record.transcript },
    { id: "translation", title: "Translation", body: record.translation },
  ].filter(({ body }) => body.trim());

  return (
    <article>
      <PageIntro title={record.title} lead={record.summary} />
      <div className="site-width grid items-start gap-10 pb-10 md:grid-cols-[2fr_1fr] md:pb-14">
        <div className="min-w-0 space-y-8">
          {files.map((file) => <Media key={file.id} file={file} base={fileBase} />)}
          {texts.map(({ id, title, body }) => (
            <section key={id} aria-labelledby={id} className="panel panel-feature">
              <h2 id={id} className="mb-4 text-xl">{title}</h2>
              <Prose>{body}</Prose>
            </section>
          ))}
        </div>
        <div className="panel space-y-6 px-6.5 py-7">
          <dl className="space-y-5 text-base [&_dt]:text-sm [&_dt]:text-label">
            {details.filter(([, value]) => value).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="border-t pt-5 text-base">
            <h2 className="text-base">Cite this record</h2>
            <p className="mt-2 break-words text-muted-foreground">{citation(record)}</p>
          </div>
          <p className="border-t pt-5 text-base">
            <Link href={`/takedown?item=${record.code}`} className="underline underline-offset-4">
              Ask for this to be changed or removed
            </Link>
          </p>
        </div>
      </div>
      {related.length > 0 && (
        <Section id="related" title="Related records">
          <RecordCards records={related} />
        </Section>
      )}
    </article>
  );
}

export function ExhibitionView({ exhibition, records }: { exhibition: Exhibition; records: RecordCard[] }) {
  return (
    <article>
      <PageIntro
        title={exhibition.title}
        lead={exhibition.summary}
      />
      {exhibition.body.trim() && (
        <div className="site-width pb-10">
          <div className="panel panel-feature mx-auto max-w-3xl"><Prose>{exhibition.body}</Prose></div>
        </div>
      )}
      <Section id="records" title="In this exhibition">
        {records.length > 0 ? <RecordCards records={records} /> : <EmptyState>The records for this exhibition are being prepared.</EmptyState>}
      </Section>
    </article>
  );
}

export const ContributeButton = () => (
  <Button asChild><Link href="/archive/contribute">Contribute to the archive</Link></Button>
);
