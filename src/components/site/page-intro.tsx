type Props = { title: string; lead?: string; children?: React.ReactNode };

export function PageIntro({ title, lead, children }: Props) {
  return (
    <div className="lit">
      <div className="site-width py-10 text-center md:py-14">
        <div className="fade-up mx-auto max-w-3xl">
          <h1 className="text-balance text-[clamp(1.875rem,3.4vw,3.125rem)]">{title}</h1>
          {lead && <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">{lead}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}
