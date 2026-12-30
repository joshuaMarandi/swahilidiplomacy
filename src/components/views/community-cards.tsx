import { ContentImage } from "@/components/site/content-image";
import type { Partner, Person } from "@/lib/content";

export function PersonCard({ person }: { person: Person }) {
  return (
    <>
      <ContentImage item={person} />
      <h3 className="text-[1.1875rem]">{person.name}</h3>
      {person.role_title && <p className="text-label">{person.role_title}</p>}
      {person.bio && <p className="text-base text-muted-foreground">{person.bio}</p>}
    </>
  );
}

export function PartnerCard({ partner }: { partner: Partner }) {
  return (
    <>
      <ContentImage item={partner} />
      <h3 className="text-[1.1875rem]">
        {partner.website_url ? (
          <a href={partner.website_url} className="underline underline-offset-4">
            {partner.name}
          </a>
        ) : (
          partner.name
        )}
      </h3>
      {partner.description && <p className="text-base text-muted-foreground">{partner.description}</p>}
    </>
  );
}
