import { notFound } from "next/navigation";
import { SiteShell } from "@/components/site/site-shell";
import { Section } from "@/components/site/section";
import { ExhibitionView, RecordPageView } from "@/components/views/archive-views";
import { PartnerCard, PersonCard } from "@/components/views/community-cards";
import { EventView } from "@/components/views/event-view";
import { PolicyView } from "@/components/views/page-view";
import { ProgramView } from "@/components/views/program-view";
import { text } from "@/i18n";
import { exhibitionSchema, getRecordsByCode, recordSchema } from "@/lib/archive";
import { eventSchema, pageSchema, partnerSchema, personSchema, programSchema } from "@/lib/content";
import { getFiles, getRow } from "@/staff/data";
import { getModule } from "@/staff/session";
import type { Row } from "@/staff/values";

async function view(key: string, row: Row) {
  switch (key) {
    case "programs":
      return <ProgramView program={programSchema.parse(row)} upcoming={[]} />;
    case "events":
      return <EventView event={eventSchema.parse({ ...row, program: row.program ? { ...row.program, slug: "" } : null })} />;
    case "pages":
      return <PolicyView page={pageSchema.parse(row)} />;
    case "people":
      return <Section id="team" title="Student team"><div className="panel mx-auto max-w-sm space-y-3 px-6.5 py-7"><PersonCard person={personSchema.parse(row)} /></div></Section>;
    case "partners":
      return <Section id="partners" title="Partners"><div className="panel mx-auto max-w-lg space-y-3 px-6.5 py-7"><PartnerCard partner={partnerSchema.parse(row)} /></div></Section>;
    case "records": {
      const record = recordSchema.parse(row);
      const files = (await getFiles("record_id", record.id)).filter((file) => file.is_public);
      return <RecordPageView record={record} files={files} related={await getRecordsByCode(record.related_codes)} fileBase="/staff/files" />;
    }
    case "exhibitions": {
      const exhibition = exhibitionSchema.parse(row);
      return <ExhibitionView exhibition={exhibition} records={await getRecordsByCode(exhibition.record_codes)} />;
    }
    default:
      return null;
  }
}

/** The saved record as the public would see it, published or not. */
export default async function PreviewPage({ params }: PageProps<"/staff/preview/[module]/[id]">) {
  const { module, id } = await params;
  const found = await getModule(module);
  const row = found?.config.publish ? await getRow(found.config, id) : null;
  if (!row) notFound();
  return (
    <>
      <p role="status" className="no-print bg-gold px-4 py-2 text-center text-base font-medium text-[#143C32]">{text.preview.banner}</p>
      <SiteShell>{await view(module, row)}</SiteShell>
    </>
  );
}
