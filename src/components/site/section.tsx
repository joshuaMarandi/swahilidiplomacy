import { Reveal } from "@/components/site/reveal";

/** A full-width band with its own pool of light. */
export function Band({ children, ...props }: React.ComponentProps<"section">) {
  return (
    <section {...props} className="lit py-10 md:py-14">
      <Reveal className="site-width">{children}</Reveal>
    </section>
  );
}

type SectionProps = {
  id: string;
  title: string;
  eyebrow?: string;
  intro?: string;
  children: React.ReactNode;
};

export function Section({ id, title, eyebrow, intro, children }: SectionProps) {
  return (
    <Band aria-labelledby={id}>
      <div className="mx-auto max-w-2xl text-center">
        {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
        <h2 id={id} className="text-balance text-[clamp(1.625rem,2.6vw,2.375rem)]">
          {title}
        </h2>
        {intro && <p className="mt-4 text-muted-foreground">{intro}</p>}
      </div>
      <div className="mt-8">{children}</div>
    </Band>
  );
}

/** Shown when nothing is published yet: says so plainly and invites people in. */
export function EmptyState({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="panel panel-feature mx-auto max-w-2xl text-center">
      <p>{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
