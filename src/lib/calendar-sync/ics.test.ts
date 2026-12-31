import { describe, expect, it } from "vitest";
import { normalizeFeedUrl, parseIcsFeed } from "./ics";

const CHI = "America/Chicago";

describe("normalizeFeedUrl", () => {
  it("unwraps Outlook Safe Links", () => {
    const wrapped =
      "https://na01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fapi.teamreach.net%2Fapi%2Fevents%2Fteams%2F1242719%2Fical&data=05%7C02&reserved=0";
    expect(normalizeFeedUrl(wrapped)).toBe("https://api.teamreach.net/api/events/teams/1242719/ical");
  });

  it("turns webcal into https and unwraps Google redirects", () => {
    expect(normalizeFeedUrl(" webcal://example.com/team.ics ")).toBe("https://example.com/team.ics");
    expect(normalizeFeedUrl("https://www.google.com/url?q=webcal%3A%2F%2Fexample.com%2Fa.ics&sa=D")).toBe("https://example.com/a.ics");
  });

  it("rejects things that aren't web links", () => {
    expect(normalizeFeedUrl("")).toBeNull();
    expect(normalizeFeedUrl("not a link")).toBeNull();
    expect(normalizeFeedUrl("ftp://example.com/a.ics")).toBeNull();
  });
});

// One feed with the cases that usually go wrong
const FEED = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:U10 Soccer",
  "BEGIN:VEVENT",
  "UID:game-1",
  "SUMMARY:Game vs. Eagles\\, home",
  "LOCATION:Field 3",
  "DTSTART:20270109T150000Z",
  "DTEND:20270109T163000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:tourney",
  "SUMMARY:Tournament",
  "DTSTART;VALUE=DATE:20270116",
  "DTEND;VALUE=DATE:20270118",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:local-time",
  "SUMMARY:Team photos",
  "DTSTART;TZID=America/Chicago:20270112T173000",
  "DTEND;TZID=America/Chicago:20270112T180000",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:practice",
  "SUMMARY:Practice",
  "DTSTART;TZID=America/Chicago:20270105T180000",
  "DTEND;TZID=America/Chicago:20270105T193000",
  "RRULE:FREQ=WEEKLY;COUNT=4",
  "EXDATE;TZID=America/Chicago:20270112T180000",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:practice",
  "RECURRENCE-ID;TZID=America/Chicago:20270119T180000",
  "SUMMARY:Practice (moved)",
  "DTSTART;TZID=America/Chicago:20270119T190000",
  "DTEND;TZID=America/Chicago:20270119T203000",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:rained-out",
  "SUMMARY:Cancelled game",
  "STATUS:CANCELLED",
  "DTSTART:20270110T150000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:far-away",
  "SUMMARY:Next season",
  "DTSTART:20280101T150000Z",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("parseIcsFeed", () => {
  const parsed = parseIcsFeed(FEED, { from: new Date("2027-01-01T00:00:00Z"), to: new Date("2027-07-01T00:00:00Z"), timezone: CHI });
  const byTitle = (title: string) => parsed.events.filter((e) => e.title === title);

  it("reads the feed's name", () => {
    expect(parsed.name).toBe("U10 Soccer");
  });

  it("keeps UTC times and unescapes text", () => {
    expect(byTitle("Game vs. Eagles, home")[0]).toMatchObject({
      uid: "game-1",
      starts_at: "2027-01-09T15:00:00.000Z",
      ends_at: "2027-01-09T16:30:00.000Z",
      location: "Field 3",
      all_day: false,
    });
  });

  it("makes all-day events family-local days with an exclusive end", () => {
    expect(byTitle("Tournament")[0]).toMatchObject({
      starts_at: "2027-01-16T06:00:00.000Z",
      ends_at: "2027-01-18T06:00:00.000Z",
      all_day: true,
    });
  });

  it("applies a named timezone with our own rules, not the server clock", () => {
    // 5:30 pm Chicago in January = 23:30 UTC
    expect(byTitle("Team photos")[0].starts_at).toBe("2027-01-12T23:30:00.000Z");
  });

  it("expands repeats, skips excluded dates, and applies one-off changes", () => {
    const practices = [...byTitle("Practice"), ...byTitle("Practice (moved)")].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    expect(practices.map((p) => [p.title, p.starts_at])).toEqual([
      ["Practice", "2027-01-06T00:00:00.000Z"], // Jan 5, 6 pm Chicago
      // Jan 12 excluded
      ["Practice (moved)", "2027-01-20T01:00:00.000Z"], // Jan 19 moved to 7 pm
      ["Practice", "2027-01-27T00:00:00.000Z"],
    ]);
    expect(new Set(practices.map((p) => p.uid)).size).toBe(3);
  });

  it("leaves out cancelled events and ones outside the window", () => {
    expect(byTitle("Cancelled game")).toHaveLength(0);
    expect(byTitle("Next season")).toHaveLength(0);
  });
});
