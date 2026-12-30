import logo from "@/assets/logo.png";
import type { ClubEvent } from "./content";
import { site } from "./site";

// Facts about the club and its events in the form search engines read
// (schema.org). They only repeat what the pages already say.

const club = {
  "@type": "Organization",
  "@id": `${site.url}/#club`,
  name: site.name,
  alternateName: site.shortName,
  url: site.url,
};

export const clubData = () => ({
  "@context": "https://schema.org",
  "@graph": [
    { ...club, logo: new URL(logo.src, site.url).href, slogan: site.tagline, description: site.status },
    { "@type": "WebSite", "@id": `${site.url}/#website`, name: site.name, url: site.url, inLanguage: "en", publisher: { "@id": club["@id"] } },
  ],
});

const states = { scheduled: "EventScheduled", postponed: "EventPostponed", cancelled: "EventCancelled" };

/** Null when the event names no place yet, because search engines refuse events without one. */
export function eventData(event: ClubEvent) {
  const location = [
    event.venue && { "@type": "Place", name: event.venue, address: event.venue },
    event.online_url && { "@type": "VirtualLocation", url: `${site.url}/events/${event.slug}` },
  ].filter(Boolean);
  if (location.length === 0) return null;
  const mode = location.length === 2 ? "Mixed" : event.venue ? "Offline" : "Online";
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description,
    startDate: event.starts_at,
    endDate: event.ends_at,
    eventStatus: `https://schema.org/${states[event.state]}`,
    eventAttendanceMode: `https://schema.org/${mode}EventAttendanceMode`,
    location,
    url: `${site.url}/events/${event.slug}`,
    organizer: club,
  };
}
