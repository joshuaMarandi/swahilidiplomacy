import { PageIntro } from "@/components/site/page-intro";
import { Prose } from "@/components/site/prose";
import type { Page } from "@/lib/content";

export function PolicyView({ page }: { page: Page }) {
  return (
    <article>
      <PageIntro title={page.title} lead={page.summary} />
      <div className="site-width pb-10 md:pb-14">
        <div className="panel panel-feature mx-auto max-w-3xl">
          <Prose>{page.body}</Prose>
        </div>
      </div>
    </article>
  );
}
