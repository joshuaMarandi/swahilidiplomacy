import Link from "next/link";
import { ContentImage } from "@/components/site/content-image";
import { EventList } from "@/components/site/event-list";
import { PageIntro } from "@/components/site/page-intro";
import { Prose } from "@/components/site/prose";
import { Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import type { ClubEvent, Program } from "@/lib/content";

export function ProgramView({ program, upcoming }: { program: Program; upcoming: ClubEvent[] }) {
  return (
    <article>
      <PageIntro title={program.title}>
        {program.swahili_title && (
          <p lang="sw" className="mt-3 text-xl text-label">
            {program.swahili_title}
          </p>
        )}
        <p className="mt-5 text-lg text-muted-foreground">{program.summary}</p>
      </PageIntro>
      <div className="site-width pb-10 md:pb-14">
        <div className="mx-auto max-w-3xl space-y-10">
        {program.image_path && (
          <ContentImage item={program} preload />
        )}
        <div className="panel panel-feature">
          <Prose>{program.body}</Prose>
        </div>
        <p className="text-center">
        <Button asChild>
          <Link href="/get-involved">Get involved</Link>
        </Button>
        </p>
        </div>
      </div>
      {upcoming.length > 0 && (
        <Section id="program-events" title="Upcoming events">
          <EventList events={upcoming} />
        </Section>
      )}
    </article>
  );
}
