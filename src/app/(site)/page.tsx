import type { Metadata } from "next";
import Link from "next/link";
import { BaobabScene } from "@/components/baobab/baobab-scene";
import { EventList } from "@/components/site/event-list";
import { ProgramList } from "@/components/site/program-list";
import { EmptyState, Band, Section } from "@/components/site/section";
import { StructuredData } from "@/components/site/structured-data";
import { Button } from "@/components/ui/button";
import { getBaobabStories } from "@/lib/archive";
import { getEvents, getPrograms } from "@/lib/content";
import { splitEvents } from "@/lib/events";
import { collections, pageMetadata, pillars, site } from "@/lib/site";
import { clubData } from "@/lib/structured-data";

export const metadata: Metadata = {
  ...pageMetadata(
    site.name,
    "A proposed, student-led club for Swahili language, cultural exchange and people-to-people diplomacy. Everyone is welcome, and you do not need to speak Swahili.",
    "/",
  ),
  title: { absolute: `${site.name}: Swahili language and cultural exchange` },
};

export default async function HomePage() {
  const [programs, events, stories] = await Promise.all([getPrograms(), getEvents(), getBaobabStories()]);
  const featured = programs.filter((program) => program.is_featured);
  const cards = (featured.length > 0 ? featured : programs).slice(0, 3);
  const upcoming = splitEvents(events).upcoming.slice(0, 3);

  return (
    <>
      <StructuredData data={clubData()} />
      <section aria-labelledby="hero-title" className="hero grid lg:min-h-[calc(100svh-var(--header-height)+4rem)]">
        <div className="site-width grid gap-8 py-8 lg:grid-cols-[5fr_7fr] lg:gap-8 lg:pb-21 lg:pt-5">
          <div className="relative z-10 lg:self-center lg:pb-[20svh]">
            <p lang="sw" className="eyebrow fade-up [animation-delay:.08s]">
              Lugha, Utamaduni, Umoja
            </p>
            <h1 id="hero-title" className="fade-up mt-4 text-[clamp(1.875rem,3.4vw,3.125rem)] [animation-delay:.22s]">
              Connecting cultures. <span className="block">Building bridges.</span>
              <span className="mt-4 block max-w-md text-[max(.46em,.96875rem)] font-normal leading-normal tracking-normal text-muted-foreground">
                {site.description}
              </span>
            </h1>
            <div className="fade-up mt-6 flex gap-3 [animation-delay:.36s] max-sm:gap-2 max-sm:*:flex-auto max-sm:*:px-2 max-sm:*:text-[clamp(.75rem,3.6vw,.9375rem)] max-sm:*:tracking-normal lg:mt-8">
              <Button asChild>
                <Link href="/programs">Explore our programs</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/get-involved">Join the community</Link>
              </Button>
            </div>
          </div>
          <BaobabScene
            topics={stories.topics}
            countries={stories.countries}
            contributeHref="/archive/contribute"
          />
        </div>
      </section>

      <Section
        id="pillars"
        eyebrow="What we stand on"
        title="Three words guide us"
        intro="You do not need to speak any Swahili to take part."
      >
        <ul className="grid gap-4.5 md:grid-cols-3">
          {pillars.map(({ swahili, english, text }) => (
            <li key={swahili} className="panel panel-feature">
              <p className="dot-label">{english}</p>
              <h3 lang="sw" className="mt-4 text-3xl">
                {swahili}
              </h3>
              <p className="mt-3 text-[1.0625rem]">{text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="programs" eyebrow="Programs" title="Ways to meet across cultures">
        {cards.length > 0 ? (
          <>
            <ProgramList programs={cards} headingLevel="h3" />
            <p className="mt-10 text-center">
              <Button asChild variant="outline">
                <Link href="/programs">See all programs</Link>
              </Button>
            </p>
          </>
        ) : (
          <EmptyState>Our programs are being prepared. Please check back soon.</EmptyState>
        )}
      </Section>

      <Band aria-labelledby="archive">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="eyebrow">Pamoja archive</p>
            <h2 id="archive" className="mt-4 text-balance text-[clamp(1.625rem,2.6vw,2.375rem)]">
              Every culture has a story.
            </h2>
            <p className="mt-4 max-w-md text-muted-foreground">
              A digital archive of voices, recipes, dances and memories, shared with permission by the people they
              belong to.
            </p>
            <Button asChild variant="outline" className="mt-7">
              <Link href="/archive">Visit the archive</Link>
            </Button>
          </div>
          <div className="panel panel-feature">
            <p className="dot-label">Collections</p>
            <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5">
              {collections.map(({ swahili, english }) => (
                <li key={swahili} className="leading-snug">
                  <span lang="sw" className="block font-medium text-strong">
                    {swahili}
                  </span>
                  <span className="text-base text-muted-foreground">{english}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Band>

      <Section
        id="journal"
        eyebrow="Pamoja journal"
        title="A student journal is on its way"
        intro="Essays, research, poetry and photography on culture and diplomacy. The first call for submissions will appear here."
      >
        <p className="text-center">
          <Button asChild variant="outline">
            <Link href="/journal">About the journal</Link>
          </Button>
        </p>
      </Section>

      <Section id="events" eyebrow="Events" title="Next events">
        {upcoming.length > 0 ? (
          <>
            <EventList events={upcoming} />
            <p className="mt-10 text-center">
              <Button asChild variant="outline">
                <Link href="/events">See all events</Link>
              </Button>
            </p>
          </>
        ) : (
          <EmptyState
            action={
              <Button asChild variant="outline">
                <Link href="/get-involved">Help plan the first one</Link>
              </Button>
            }
          >
            No events are scheduled yet. Have an idea for a gathering?
          </EmptyState>
        )}
      </Section>

      <Band aria-labelledby="invitation">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="invitation" className="text-balance text-[clamp(1.875rem,3.4vw,3.125rem)]">
            Bring your language, your questions and your story
          </h2>
          <p className="mt-5 text-lg text-muted-foreground">
            The people who join now will help decide what the club becomes.
          </p>
          <Button asChild className="mt-8">
            <Link href="/get-involved">Join the community</Link>
          </Button>
        </div>
      </Band>
    </>
  );
}
