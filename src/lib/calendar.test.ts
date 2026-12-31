import { describe, expect, it } from "vitest";
import { eventTiming, isIsoDate, localDate, timeLabel, zonedToUtc } from "./calendar";

const CHI = "America/Chicago";

describe("zonedToUtc", () => {
  it("converts wall-clock time in the family's timezone", () => {
    expect(zonedToUtc("2027-01-09", "09:30", CHI).toISOString()).toBe("2027-01-09T15:30:00.000Z"); // CST, UTC-6
    expect(zonedToUtc("2027-07-09", "09:30", CHI).toISOString()).toBe("2027-07-09T14:30:00.000Z"); // CDT, UTC-5
    expect(zonedToUtc("2027-01-09", "23:15", "Asia/Tokyo").toISOString()).toBe("2027-01-09T14:15:00.000Z");
  });

  it("handles the days the clocks change", () => {
    // Spring forward on Mar 14, 2027: 1:30am is CST, 3:30am is CDT
    expect(zonedToUtc("2027-03-14", "01:30", CHI).toISOString()).toBe("2027-03-14T07:30:00.000Z");
    expect(zonedToUtc("2027-03-14", "03:30", CHI).toISOString()).toBe("2027-03-14T08:30:00.000Z");
  });
});

describe("isIsoDate", () => {
  it("accepts only real YYYY-MM-DD dates", () => {
    expect(isIsoDate("2027-02-28")).toBe(true);
    expect(isIsoDate("2027-02-30")).toBe(false);
    expect(isIsoDate("Feb 3")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });
});

describe("eventTiming", () => {
  it("makes timed events, dropping a bad end", () => {
    expect(eventTiming({ date: "2027-01-09", start_time: "09:00", end_date: null, end_time: "10:30" }, CHI)).toEqual({
      starts_at: "2027-01-09T15:00:00.000Z",
      ends_at: "2027-01-09T16:30:00.000Z",
      all_day: false,
    });
    expect(eventTiming({ date: "2027-01-09", start_time: "09:00", end_date: null, end_time: "08:00" }, CHI)?.ends_at).toBeNull();
  });

  it("makes all-day events from local midnight to the day after the last day", () => {
    expect(eventTiming({ date: "2027-01-09", start_time: null, end_date: "2027-01-10", end_time: null }, CHI)).toEqual({
      starts_at: "2027-01-09T06:00:00.000Z",
      ends_at: "2027-01-11T06:00:00.000Z",
      all_day: true,
    });
  });

  it("rejects a malformed date", () => {
    expect(eventTiming({ date: "next Friday", start_time: null, end_date: null, end_time: null }, CHI)).toBeNull();
  });
});

describe("labels", () => {
  it("reads times and days in the family's timezone", () => {
    expect(localDate("2027-01-10T03:00:00.000Z", CHI)).toBe("2027-01-09");
    expect(timeLabel({ starts_at: "2027-01-09T15:00:00.000Z", ends_at: "2027-01-09T16:30:00.000Z", all_day: false }, CHI)).toBe(
      "9am–10:30am",
    );
    expect(timeLabel({ starts_at: "2027-01-09T06:00:00.000Z", ends_at: "2027-01-10T06:00:00.000Z", all_day: true }, CHI)).toBe(
      "All day",
    );
    expect(timeLabel({ starts_at: "2027-01-09T06:00:00.000Z", ends_at: "2027-01-11T06:00:00.000Z", all_day: true }, CHI)).toBe(
      "All day, through Sun, Jan 10",
    );
  });
});
