import { CardGrid } from "@/components/site/card-grid";
import { PageIntro } from "@/components/site/page-intro";
import { Prose } from "@/components/site/prose";
import { Section } from "@/components/site/section";
import { getPages } from "@/lib/content";
import { framework, pageMetadata, site } from "@/lib/site";

const getAbout = async () => (await getPages()).find((page) => page.slug === "about");

export async function generateMetadata() {
  const about = await getAbout();
  return pageMetadata("About", about?.summary || site.description, "/about");
}

/** The text as cards: one for the opening, then one for each heading staff add in the editor. */
const toCards = (body: string) =>
  body
    .split(/^(?=## )/m)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [, title = "Who we are", text = part] = part.match(/^## (.+)\n?([\s\S]*)$/) ?? [];
      return { title, text };
    });

export default async function AboutPage() {
  const about = await getAbout();
  const cards = toCards(about?.body || site.status);
  return (
    <>
      <PageIntro title={about?.title ?? "About the club"} lead={about?.summary || site.description} />
      <div className="site-width pb-10 md:pb-14">
        <ul className="grid gap-4.5 lg:grid-cols-3">
          {cards.map(({ title, text }) => (
            <li key={title} className="panel panel-feature text-base!">
              <h2 className="mb-4 text-[1.375rem]">{title}</h2>
              <Prose>{text}</Prose>
            </li>
          ))}
        </ul>
      </div>
      <Section id="framework" eyebrow="How we work" title="The PAMOJA framework" intro="Six commitments guide our work.">
        <CardGrid cards={framework} headingLevel="h3" />
      </Section>
    </>
  );
}
