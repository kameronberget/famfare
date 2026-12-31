// Family calendar helpers: turning a wall-clock date and time in the family's
// timezone into an instant, and labeling event times for display.

import { addDays, formatDay } from "@/lib/weeks";

export const EVENT_TYPES = ["school", "sports", "party", "appointment", "activity", "work", "other"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  school: "School",
  sports: "Sports",
  party: "Party",
  appointment: "Appointment",
  activity: "Activity",
  work: "Work",
  other: "Other",
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  // Round-trip: Date rolls Feb 30 over to Mar 2 rather than rejecting it
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

export function isTime(value: unknown): value is string {
  return typeof value === "string" && TIME.test(value);
}

// Minutes the zone is ahead of UTC at a given instant (e.g. -300 for Chicago in summer)
function offsetMinutes(timezone: string, at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - at.getTime()) / 60000);
}

// "2027-01-09" at "09:30" in America/Chicago -> the matching instant. Times that
// don't exist (the spring-forward gap) land just after the gap.
export function zonedToUtc(date: string, time: string, timezone: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  // Two passes settle the offset across DST changes
  let guess = wall - offsetMinutes(timezone, new Date(wall)) * 60000;
  guess = wall - offsetMinutes(timezone, new Date(guess)) * 60000;
  return new Date(guess);
}

export type EventTiming = { starts_at: string; ends_at: string | null; all_day: boolean };

// Builds stored times from local parts. All-day events run from local midnight
// to midnight after the last day; timed events without an end get none.
export function eventTiming(
  input: { date: string; start_time: string | null; end_date: string | null; end_time: string | null },
  timezone: string,
): EventTiming | null {
  if (!isIsoDate(input.date)) return null;
  const endDate = isIsoDate(input.end_date) && input.end_date >= input.date ? input.end_date : input.date;

  if (!isTime(input.start_time)) {
    return {
      starts_at: zonedToUtc(input.date, "00:00", timezone).toISOString(),
      ends_at: zonedToUtc(addDays(endDate, 1), "00:00", timezone).toISOString(),
      all_day: true,
    };
  }
  const start = zonedToUtc(input.date, input.start_time, timezone);
  let end = isTime(input.end_time) ? zonedToUtc(endDate, input.end_time, timezone) : null;
  if (end && end < start) end = null;
  return { starts_at: start.toISOString(), ends_at: end?.toISOString() ?? null, all_day: false };
}

// The family-local calendar date an event falls on
export function localDate(iso: string, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

function clock(iso: string, timezone: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" })
    .format(new Date(iso))
    .replace(":00", "")
    .replace(" AM", "am")
    .replace(" PM", "pm");
}

// "9:30am–11am", "All day", or "All day, through Sun, Jan 10"
export function timeLabel(event: EventTiming, timezone: string) {
  if (event.all_day) {
    if (!event.ends_at) return "All day";
    const lastDay = addDays(localDate(event.ends_at, timezone), -1);
    if (lastDay <= localDate(event.starts_at, timezone)) return "All day";
    return `All day, through ${formatDay(lastDay)}`;
  }
  const start = clock(event.starts_at, timezone);
  return event.ends_at ? `${start}–${clock(event.ends_at, timezone)}` : start;
}
