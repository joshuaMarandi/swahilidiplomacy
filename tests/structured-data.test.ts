import { expect, it, vi } from "vitest";
import { StructuredData } from "@/components/site/structured-data";
import type { ClubEvent } from "@/lib/content";
import { eventData } from "@/lib/structured-data";

vi.mock("@/assets/logo.png", () => ({ default: { src: "/logo.png" } }));

const event = {
  slug: "tea", title: "Tea", description: "Tea and talk", starts_at: "2027-02-01T18:00:00Z", ends_at: "2027-02-01T19:00:00Z",
  time_zone: "America/Los_Angeles", venue: "Room 1", online_url: null, state: "cancelled",
} as ClubEvent;

it("describes an event with its place and state", () => {
  expect(eventData(event)).toMatchObject({
    startDate: event.starts_at,
    eventStatus: "https://schema.org/EventCancelled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: [{ "@type": "Place", name: "Room 1" }],
  });
});

it("never gives away the link to join online", () => {
  const data = eventData({ ...event, venue: null, online_url: "https://meet.example/secret" });
  expect(JSON.stringify(data)).not.toContain("secret");
  expect(data).toMatchObject({ eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode" });
});

it("leaves out events without a place", () => expect(eventData({ ...event, venue: null })).toBeNull());

it("cannot be ended early by text from staff", () => {
  const { __html } = StructuredData({ data: { name: "</script><b>" } })!.props.dangerouslySetInnerHTML;
  expect(__html).not.toContain("<");
  expect(JSON.parse(__html).name).toBe("</script><b>");
});
