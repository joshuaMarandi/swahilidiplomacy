type Timed = { starts_at: string; ends_at: string };

/** An event stays in "upcoming" until it has ended. Past events run newest first. */
export function splitEvents<T extends Timed>(events: T[], now = new Date()) {
  const byStart = [...events].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  return {
    upcoming: byStart.filter((event) => Date.parse(event.ends_at) > now.getTime()),
    past: byStart.filter((event) => Date.parse(event.ends_at) <= now.getTime()).reverse(),
  };
}

/** Date and time in the event's own time zone, for example "Sunday, January 10, 2027, 6:00 PM to 8:00 PM PST". */
export function formatEventTime({ starts_at, ends_at, time_zone: timeZone }: Timed & { time_zone: string }) {
  const start = new Date(starts_at);
  const end = new Date(ends_at);
  const day = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone });
  const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  const zoned = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" });
  const endDay = day.format(start) === day.format(end) ? "" : `${day.format(end)}, `;
  return `${day.format(start)}, ${time.format(start)} to ${endDay}${zoned.format(end)}`.replaceAll("\u202f", " ");
}

export function eventDay({ starts_at, time_zone: timeZone }: { starts_at: string; time_zone: string }) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { ...options, timeZone }).format(new Date(starts_at));
  return { month: part({ month: "short" }), day: part({ day: "numeric" }), year: part({ year: "numeric" }) };
}
