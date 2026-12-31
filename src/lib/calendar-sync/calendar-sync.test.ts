import { describe, expect, it } from "vitest";
import { fromGoogleEvent, fromGraphEvent, googleEventBody, graphEventBody, type OutgoingEvent, type RemoteEvent } from "./providers";
import { syncedEventRows } from "./rows";

const CHI = "America/Chicago";

describe("fromGoogleEvent", () => {
  it("reads timed events with their offsets", () => {
    expect(
      fromGoogleEvent(
        { id: "g1", summary: "Dentist", start: { dateTime: "2027-01-09T09:00:00-06:00" }, end: { dateTime: "2027-01-09T10:00:00-06:00" } },
        CHI,
      ),
    ).toMatchObject({ uid: "g1", title: "Dentist", starts_at: "2027-01-09T15:00:00.000Z", ends_at: "2027-01-09T16:00:00.000Z", all_day: false });
  });

  it("reads all-day events as family-local days with an exclusive end", () => {
    expect(fromGoogleEvent({ id: "g2", summary: "Trip", start: { date: "2027-01-09" }, end: { date: "2027-01-11" } }, CHI)).toMatchObject({
      starts_at: "2027-01-09T06:00:00.000Z",
      ends_at: "2027-01-11T06:00:00.000Z",
      all_day: true,
    });
  });

  it("skips cancelled events and flags private and free ones", () => {
    expect(fromGoogleEvent({ id: "g3", status: "cancelled", start: { date: "2027-01-09" } }, CHI)).toBeNull();
    const e = fromGoogleEvent({ id: "g4", start: { date: "2027-01-09" }, visibility: "private", transparency: "transparent" }, CHI);
    expect(e).toMatchObject({ title: "(No title)", private: true, free: true });
  });
});

describe("fromGraphEvent", () => {
  it("reads UTC times without an offset as UTC", () => {
    expect(
      fromGraphEvent(
        { id: "m1", subject: "Standup", start: { dateTime: "2027-01-09T15:00:00.0000000" }, end: { dateTime: "2027-01-09T15:15:00.0000000" } },
        CHI,
      ),
    ).toMatchObject({ starts_at: "2027-01-09T15:00:00.000Z", ends_at: "2027-01-09T15:15:00.000Z", all_day: false });
  });

  it("reads all-day events by their dates, and flags private and free ones", () => {
    const e = fromGraphEvent(
      {
        id: "m2",
        subject: "Out of office",
        isAllDay: true,
        start: { dateTime: "2027-01-09T00:00:00.0000000" },
        end: { dateTime: "2027-01-10T00:00:00.0000000" },
        sensitivity: "private",
        showAs: "free",
      },
      CHI,
    );
    expect(e).toMatchObject({ starts_at: "2027-01-09T06:00:00.000Z", ends_at: "2027-01-10T06:00:00.000Z", all_day: true, private: true, free: true });
    expect(fromGraphEvent({ id: "m3", isCancelled: true, start: { dateTime: "2027-01-09T00:00:00" } }, CHI)).toBeNull();
  });
});

describe("syncedEventRows", () => {
  const base: RemoteEvent = {
    uid: "u",
    title: "Board meeting",
    location: "HQ",
    description: "Quarterly",
    starts_at: "2027-01-09T15:00:00.000Z",
    ends_at: "2027-01-09T16:00:00.000Z",
    all_day: false,
    private: false,
    free: false,
  };
  const source = { id: "s1", familyId: "f1", ownerMemberId: "m-mom", ownerName: "Mom" };

  it("shares details, but private events only as busy", () => {
    const rows = syncedEventRows([base, { ...base, uid: "p", private: true }], { ...source, mode: "details" });
    expect(rows[0]).toMatchObject({ title: "Board meeting", location: "HQ", member_ids: ["m-mom"], source: "calendar", calendar_source_id: "s1" });
    expect(rows[1]).toMatchObject({ title: "Mom busy", location: null, description: null });
  });

  it("shares busy blocks without details, skipping free time", () => {
    const rows = syncedEventRows([base, { ...base, uid: "f", free: true }], { ...source, mode: "busy" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: "Mom busy", location: null, description: null, external_uid: "u" });
  });

  it("shares nothing when off", () => {
    expect(syncedEventRows([base], { ...source, mode: "off" })).toEqual([]);
  });
});

describe("outgoing event bodies", () => {
  const timed: OutgoingEvent = {
    title: "Dentist",
    description: "Bring the card",
    location: "Smile Dental",
    starts_at: "2027-01-09T15:00:00.000Z",
    ends_at: null,
    all_day: false,
  };
  const allDay: OutgoingEvent = { ...timed, all_day: true, starts_at: "2027-01-09T06:00:00.000Z", ends_at: "2027-01-11T06:00:00.000Z" };

  it("gives Google an end an hour later when there's none, and dates for all-day events", () => {
    expect(googleEventBody(timed, CHI)).toMatchObject({
      summary: "Dentist",
      location: "Smile Dental",
      start: { dateTime: "2027-01-09T15:00:00.000Z" },
      end: { dateTime: "2027-01-09T16:00:00.000Z" },
    });
    expect(googleEventBody(allDay, CHI)).toMatchObject({ start: { date: "2027-01-09" }, end: { date: "2027-01-11" } });
  });

  it("gives Graph UTC times and midnight-to-midnight all-day events", () => {
    expect(graphEventBody(timed, CHI)).toMatchObject({
      subject: "Dentist",
      isAllDay: false,
      start: { dateTime: "2027-01-09T15:00:00", timeZone: "UTC" },
      end: { dateTime: "2027-01-09T16:00:00", timeZone: "UTC" },
      location: { displayName: "Smile Dental" },
    });
    expect(graphEventBody(allDay, CHI)).toMatchObject({
      isAllDay: true,
      start: { dateTime: "2027-01-09T00:00:00" },
      end: { dateTime: "2027-01-11T00:00:00" },
    });
  });
});
