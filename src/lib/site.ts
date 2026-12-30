import type { Metadata } from "next";

export const site = {
  name: "Swahili Diplomacy Club",
  shortName: "Swahili Diplomacy",
  tagline: "Connecting cultures. Building bridges. Celebrating diversity.",
  description: "A student-led space for language, cultural exchange and people-to-people diplomacy.",
  status:
    "Swahili Diplomacy Club is a proposed, student-led initiative. It does not represent the University of Oregon.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  indexable: process.env.SITE_INDEXABLE === "true",
};

export const primaryNav = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/programs", label: "Programs" },
  { href: "/events", label: "Events" },
  { href: "/archive", label: "Archive" },
  { href: "/journal", label: "Journal" },
  { href: "/get-involved", label: "Get Involved" },
];

export const footerNav = [
  { href: "/community", label: "Community" },
  { href: "/contact", label: "Contact" },
  { href: "/policies", label: "Policies" },
  { href: "/policies/accessibility", label: "Accessibility" },
];

export const pillars = [
  { swahili: "Lugha", english: "Language", text: "Every language is a way of seeing. We learn, share and listen across many." },
  { swahili: "Utamaduni", english: "Culture", text: "People speak for their own cultures, through story, art, food and ideas." },
  { swahili: "Umoja", english: "Unity", text: "We build bridges through open dialogue, including when we disagree." },
];

export const collections = [
  { swahili: "Sauti", english: "Voices" },
  { swahili: "Lugha", english: "Languages" },
  { swahili: "Mizizi", english: "Roots" },
  { swahili: "Ladha", english: "Flavours" },
  { swahili: "Ngoma", english: "Dance" },
  { swahili: "Maarifa", english: "Knowledge" },
  { swahili: "Nyumbani", english: "Home" },
  { swahili: "Kumbukumbu", english: "Memories" },
];

export const framework = [
  { title: "People-to-people diplomacy", text: "Relationships between people, built through everyday exchange." },
  { title: "African and Indigenous knowledge", text: "Knowledge treated with respect, and shared on its holders' terms." },
  { title: "Multilingualism", text: "Room for many languages, with translation where we can offer it." },
  { title: "Open dialogue", text: "Honest questions, careful listening and space to disagree." },
  { title: "Justice and representation", text: "People describe themselves instead of being described by others." },
  { title: "Arts and cultural exchange", text: "Music, food, movement and making as ways to meet." },
];

/** The picture shown when someone shares a link. */
const shareImage = {
  url: "/share.jpg",
  width: 1200,
  height: 630,
  alt: "A lion chasing antelopes past a baobab tree whose leaves form the shape of Africa",
};

/** Page metadata with its canonical address. */
export function pageMetadata(title: string, description: string, path: string): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: site.name, type: "website", locale: "en_US", images: [shareImage] },
    twitter: { card: "summary_large_image" },
  };
}
