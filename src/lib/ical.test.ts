import { describe, expect, it } from "vitest";
import { buildCalendarFeed, escapeText, foldLine, type FeedEvent } from "./ical";

const event = (overrides: Partial<FeedEvent> = {}): FeedEvent => ({
  id: "e1",
  title: "Soccer game",
  description: null,
  location: null,
  starts_at: "2027-01-09T15:00:00.000Z",
  ends_at: "2027-01-09T16:30:00.000Z",
  all_day: false,
  updated_at: "2027-01-02T10:00:00.000Z",
  cancelled_at: null,
  who: [],
  ...overrides,
});

const feed = (events: FeedEvent[]) =>
  buildCalendarFeed({ name: "The Olson Family", timezone: "America/Chicago", events }, new Date("2027-01-05T12:00:00Z"));

describe("escapeText and foldLine", () => {
  it("escapes iCalendar text", () => {
    expect(escapeText("Bring snacks, water; and a\\ball\nthanks")).toBe("Bring snacks\\, water\\; and a\\\\ball\\nthanks");
  });

  it("folds long lines at 75 octets without splitting characters", () => {
    const folded = foldLine(`SUMMARY:${"é".repeat(60)}`);
    const lines = folded.split("\r\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(lines.slice(1).every((l) => l.startsWith(" "))).toBe(true);
    expect(lines.map((l, i) => (i === 0 ? l : l.slice(1))).join("")).toBe(`SUMMARY:${"é".repeat(60)}`);
  });
});

describe("buildCalendarFeed", () => {
  it("writes a calendar with CRLF lines and a refresh hint", () => {
    const ics = feed([]);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("X-WR-CALNAME:The Olson Family");
    expect(ics).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT30M");
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
  });

  it("writes timed events in UTC", () => {
    const ics = feed([event({ location: "Field 3, North Park", who: ["Emma"], description: "Wear blue" })]);
    expect(ics).toContain("UID:e1@famfare");
    expect(ics).toContain("DTSTART:20270109T150000Z");
    expect(ics).toContain("DTEND:20270109T163000Z");
    expect(ics).toContain("LOCATION:Field 3\\, North Park");
    expect(ics).toContain("DESCRIPTION:For: Emma\\n\\nWear blue");
    expect(ics).toContain("STATUS:CONFIRMED");
  });

  it("writes all-day events as local dates with an exclusive end", () => {
    // Midnight Jan 9 to midnight Jan 11, Chicago time
    const ics = feed([event({ all_day: true, starts_at: "2027-01-09T06:00:00.000Z", ends_at: "2027-01-11T06:00:00.000Z" })]);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270109");
    expect(ics).toContain("DTEND;VALUE=DATE:20270111");
  });

  it("marks cancelled events and leaves out a missing end", () => {
    const ics = feed([event({ ends_at: null, cancelled_at: "2027-01-03T00:00:00Z" })]);
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).not.toContain("DTEND");
  });
});
