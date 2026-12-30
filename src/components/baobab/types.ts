export type BaobabItem = {
  title: string;
  text: string;
  href?: string;
  /** Only published items are ever shown. */
  status: "published" | "draft";
};

/** One part of culture shown at the roots, such as language or food. */
export type CultureTopic = { id: string; label: string; items: BaobabItem[] };

export type BaobabSceneProps = {
  topics: CultureTopic[];
  /** Keyed by ISO 3166-1 numeric code, for example "834" for Tanzania. */
  countries: Record<string, BaobabItem[]>;
  /** Where "contribute" invitations lead. */
  contributeHref: string;
};

export type Part = "culture" | "diplomacy";
