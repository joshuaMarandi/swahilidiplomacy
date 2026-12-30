import type { MetadataRoute } from "next";
import { getExhibitions, getRecordSlugs } from "@/lib/archive";
import { getEvents, getPages, getPrograms } from "@/lib/content";
import { primaryNav, site } from "@/lib/site";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [programs, events, pages, records, exhibitions] = await Promise.all([
    getPrograms(), getEvents(), getPages(), getRecordSlugs(), getExhibitions(),
  ]);
  const paths = [
    ...primaryNav.map(({ href }) => href),
    ...(exhibitions.length > 0 ? ["/archive/exhibitions"] : []),
    "/archive/contribute",
    ...records.map(({ slug }) => `/archive/${slug}`),
    ...exhibitions.map(({ slug }) => `/archive/exhibitions/${slug}`),
    "/takedown",
    "/community",
    "/contact",
    "/policies",
    ...programs.map(({ slug }) => `/programs/${slug}`),
    ...events.map(({ slug }) => `/events/${slug}`),
    ...pages.filter(({ kind }) => kind === "policy").map(({ slug }) => `/policies/${slug}`),
  ];
  return paths.map((path) => ({ url: new URL(path, site.url).href }));
}
