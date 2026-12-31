// Builds the family's iCalendar (RFC 5545) feed for calendar apps such as
// Skylight, Apple Calendar, Google Calendar and Outlook. Pure, for testing.

import { addDays } from "@/lib/weeks";
import { localDate } from "@/lib/calendar";

export type FeedEvent = {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  updated_at: string;
  cancelled_at: string | null;
  // Display names of the family members it's for
  who: string[];
};

// TEXT values escape backslash, semicolon, comma and newlines
export function escapeText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Lines longer than 75 octets continue on the next line after a space,
// without splitting a multi-byte character
export function foldLine(line: string) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    // Continuation lines start with a space, which counts toward the 75
    const limit = parts.length === 0 ? 75 : 74;
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

// 2027-01-09T15:00:00.000Z -> 20270109T150000Z
function utcStamp(iso: string) {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function dateValue(isoDate: string) {
  return isoDate.replace(/-/g, "");
}

function eventLines(event: FeedEvent, timezone: string, now: Date) {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.id}@famfare`,
    `DTSTAMP:${utcStamp(now.toISOString())}`,
    `LAST-MODIFIED:${utcStamp(event.updated_at)}`,
  ];
  if (event.all_day) {
    // All-day events are floating dates in the family's timezone; end is exclusive
    const start = localDate(event.starts_at, timezone);
    const end = event.ends_at ? localDate(event.ends_at, timezone) : addDays(start, 1);
    lines.push(`DTSTART;VALUE=DATE:${dateValue(start)}`, `DTEND;VALUE=DATE:${dateValue(end > start ? end : addDays(start, 1))}`);
  } else {
    lines.push(`DTSTART:${utcStamp(event.starts_at)}`);
    if (event.ends_at) lines.push(`DTEND:${utcStamp(event.ends_at)}`);
  }
  lines.push(`SUMMARY:${escapeText(event.title)}`);
  if (event.location) lines.push(`LOCATION:${escapeText(event.location)}`);
  const notes = [event.who.length > 0 ? `For: ${event.who.join(", ")}` : null, event.description].filter(Boolean).join("\n\n");
  if (notes) lines.push(`DESCRIPTION:${escapeText(notes)}`);
  if (event.who.length > 0) lines.push(`CATEGORIES:${event.who.map(escapeText).join(",")}`);
  lines.push(`STATUS:${event.cancelled_at ? "CANCELLED" : "CONFIRMED"}`, "TRANSP:OPAQUE", "END:VEVENT");
  return lines;
}

export function buildCalendarFeed(
  feed: { name: string; timezone: string; events: FeedEvent[] },
  now = new Date(),
) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Famfare//Family Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(feed.name)}`,
    `X-WR-TIMEZONE:${feed.timezone}`,
    // Ask subscribing apps to check back every 30 minutes (many poll less often)
    "REFRESH-INTERVAL;VALUE=DURATION:PT30M",
    "X-PUBLISHED-TTL:PT30M",
    ...feed.events.flatMap((e) => eventLines(e, feed.timezone, now)),
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}
