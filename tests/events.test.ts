import { describe, expect, it } from "vitest";
import { eventDay, formatEventTime, splitEvents } from "@/lib/events";

const make = (starts_at: string, ends_at: string) => ({ starts_at, ends_at, time_zone: "America/Los_Angeles" });

describe("event dates", () => {
  it("are shown in the event's own time zone", () => {
    const event = make("2027-01-11T02:00:00Z", "2027-01-11T04:00:00Z");
    expect(formatEventTime(event)).toBe("Sunday, January 10, 2027, 6:00 PM to 8:00 PM PST");
    expect(eventDay(event)).toEqual({ month: "Jan", day: "10", year: "2027" });
  });

  it("name the end day when an event runs past midnight", () => {
    expect(formatEventTime(make("2027-07-02T04:00:00Z", "2027-07-02T08:00:00Z"))).toBe(
      "Thursday, July 1, 2027, 9:00 PM to Friday, July 2, 2027, 1:00 AM PDT",
    );
  });

  it("keep an event upcoming until it ends", () => {
    const old = make("2027-01-01T00:00Z", "2027-01-01T01:00Z");
    const recent = make("2027-01-05T00:00Z", "2027-01-05T01:00Z");
    const running = make("2027-01-10T00:00Z", "2027-01-10T05:00Z");
    const later = make("2027-02-01T00:00Z", "2027-02-01T01:00Z");
    expect(splitEvents([later, old, running, recent], new Date("2027-01-10T01:00Z"))).toEqual({
      upcoming: [running, later],
      past: [recent, old],
    });
  });
});
