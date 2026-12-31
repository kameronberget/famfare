// Calendar feeds (iCal / .ics) from team and school apps: cleaning up the link
// a parent pastes, and turning the feed into events for the family calendar.
// Pure, for testing. Times are converted with the family's timezone rules
// rather than the server clock (servers run in UTC).

import ICAL from "ical.js";
import { zonedToUtc } from "@/lib/calendar";
import { addDays } from "@/lib/weeks";
import type { RemoteEvent } from "./providers";

// Links copied from email are often wrapped (Outlook Safe Links, Google
// redirects) or use webcal://. Returns the real https feed address, or null.
export function normalizeFeedUrl(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;
  if (/^webcals?:\/\//i.test(value)) value = value.replace(/^webcals?:\/\//i, "https://");
  for (let i = 0; i < 3; i++) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const wrapped =
      (url.hostname.endsWith("safelinks.protection.outlook.com") && url.searchParams.get("url")) ||
      (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.pathname === "/url" && (url.searchParams.get("q") ?? url.searchParams.get("url")));
    if (wrapped) {
      value = wrapped.replace(/^webcals?:\/\//i, "https://");
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  }
  return null;
}

// How far out to expand repeating events, so one bad rule can't run forever
const MAX_OCCURRENCES = 1000;

function text(value: unknown, max: number) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

function isTimezone(name: string | null | undefined): name is string {
  if (!name) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateOf = (t: ICAL.Time) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;

// One point in time from the feed. UTC stays UTC; a named zone (TZID) or the
// feed's default zone is applied with our own rules; anything else is the family's.
function instant(t: ICAL.Time, tzid: string | null, fallbackZone: string) {
  if (t.zone?.tzid === "UTC") return new Date(Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second));
  const zone = isTimezone(tzid) ? tzid : fallbackZone;
  return zonedToUtc(dateOf(t), `${pad(t.hour)}:${pad(t.minute)}`, zone);
}

export type ParsedFeed = { name: string | null; events: RemoteEvent[] };

export function parseIcsFeed(ics: string, options: { from: Date; to: Date; timezone: string }): ParsedFeed {
  const root = new ICAL.Component(ICAL.parse(ics));
  const feedZone = root.getFirstPropertyValue("x-wr-timezone");
  const fallbackZone = isTimezone(typeof feedZone === "string" ? feedZone : null) ? (feedZone as string) : options.timezone;
  const name = text(root.getFirstPropertyValue("x-wr-calname"), 120);

  // Repeating events and their one-off changes (RECURRENCE-ID) share a UID
  const vevents = root.getAllSubcomponents("vevent");
  const masters = new Map<string, ICAL.Event>();
  const exceptions: ICAL.Event[] = [];
  for (const component of vevents) {
    const event = new ICAL.Event(component);
    if (event.isRecurrenceException()) exceptions.push(event);
    else if (event.uid) masters.set(event.uid, event);
  }
  for (const exception of exceptions) masters.get(exception.uid)?.relateException(exception);

  const events: RemoteEvent[] = [];
  const add = (event: ICAL.Event, start: ICAL.Time, end: ICAL.Time | null, uid: string) => {
    const component = event.component;
    if (String(component.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") return;
    const tzid = component.getFirstProperty("dtstart")?.getParameter("tzid") ?? null;
    const zone = typeof tzid === "string" ? tzid : null;

    let timing: Pick<RemoteEvent, "starts_at" | "ends_at" | "all_day">;
    if (start.isDate) {
      // All-day: family-local midnight to midnight after the last day (DTEND is exclusive)
      const first = dateOf(start);
      const endDate = end?.isDate && dateOf(end) > first ? dateOf(end) : addDays(first, 1);
      timing = {
        starts_at: zonedToUtc(first, "00:00", options.timezone).toISOString(),
        ends_at: zonedToUtc(endDate, "00:00", options.timezone).toISOString(),
        all_day: true,
      };
    } else {
      const startsAt = instant(start, zone, fallbackZone);
      const endsAt = end && !end.isDate ? instant(end, zone, fallbackZone) : null;
      timing = { starts_at: startsAt.toISOString(), ends_at: endsAt && endsAt >= startsAt ? endsAt.toISOString() : null, all_day: false };
    }

    // Keep what overlaps the window
    const startMs = Date.parse(timing.starts_at);
    const endMs = timing.ends_at ? Date.parse(timing.ends_at) : startMs;
    if (endMs < options.from.getTime() || startMs > options.to.getTime()) return;

    const klass = String(component.getFirstPropertyValue("class") ?? "").toUpperCase();
    events.push({
      uid,
      title: text(event.summary, 200) ?? "(No title)",
      location: text(event.location, 300),
      description: text(event.description, 1000),
      ...timing,
      private: klass === "PRIVATE" || klass === "CONFIDENTIAL",
      free: String(component.getFirstPropertyValue("transp") ?? "").toUpperCase() === "TRANSPARENT",
    });
  };

  for (const event of masters.values()) {
    if (!event.isRecurring()) {
      add(event, event.startDate, event.endDate ?? null, event.uid);
      continue;
    }
    const iterator = event.iterator();
    for (let i = 0, next = iterator.next(); next && i < MAX_OCCURRENCES; i++, next = iterator.next()) {
      // Stop once occurrences start past the window
      if (next.toJSDate().getTime() > options.to.getTime() + 2 * 86_400_000) break;
      const details = event.getOccurrenceDetails(next);
      add(details.item, details.startDate, details.endDate ?? null, `${event.uid}:${details.recurrenceId.toString()}`);
    }
  }
  return { name, events };
}
