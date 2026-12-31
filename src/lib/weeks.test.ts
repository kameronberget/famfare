import { describe, expect, it } from "vitest";
import { addDays, familyWeeks, todayIn, weekDays, weekStartFor } from "./weeks";

describe("weeks", () => {
  it("finds the week start for Sunday- and Monday-start weeks", () => {
    // 2026-12-24 is a Thursday
    expect(weekStartFor("2026-12-24", 0)).toBe("2026-12-20");
    expect(weekStartFor("2026-12-24", 1)).toBe("2026-12-21");
    expect(weekStartFor("2026-12-20", 0)).toBe("2026-12-20");
  });

  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("lists the seven days of a week", () => {
    expect(weekDays("2026-12-27")).toEqual([
      "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02",
    ]);
  });

  it("uses the family's timezone for today", () => {
    // 03:00 UTC on Dec 25 is still Dec 24 in Minnesota
    const now = new Date("2026-12-25T03:00:00Z");
    expect(todayIn("America/Chicago", now)).toBe("2026-12-24");
    expect(todayIn("UTC", now)).toBe("2026-12-25");
  });

  it("computes this week and next week for a family", () => {
    const weeks = familyWeeks({ timezone: "America/Chicago", week_starts_on: 0 }, new Date("2026-12-24T18:00:00Z"));
    expect(weeks).toEqual({ today: "2026-12-24", thisWeek: "2026-12-20", nextWeek: "2026-12-27" });
  });
});
