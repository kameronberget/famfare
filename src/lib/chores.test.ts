import { describe, expect, it } from "vitest";
import { choresDueOn, daysLabel, parseDays, type Chore } from "./chores";

const feed: Chore = { id: "feed", title: "Feed the animals", notes: null, points: 5, kind: "assigned", pool_days: [0, 1, 2, 3, 4, 5, 6] };
const garage: Chore = { id: "garage", title: "Sweep the garage", notes: null, points: 10, kind: "pool", pool_days: [6] };
const assignments = [
  { chore_id: "feed", member_id: "emma", days: [1, 3, 5] }, // Mon, Wed, Fri
  { chore_id: "feed", member_id: "jack", days: [0, 2, 4, 6] }, // Sun, Tue, Thu, Sat
];

// 2027-01-04 is a Monday; 2027-01-09 a Saturday
describe("choresDueOn", () => {
  it("splits an assigned chore by each kid's days", () => {
    const monday = choresDueOn("2027-01-04", { chores: [feed, garage], assignments, completions: [] });
    expect(monday.map((d) => [d.chore.id, d.memberId])).toEqual([["feed", "emma"]]);

    const saturday = choresDueOn("2027-01-09", { chores: [feed, garage], assignments, completions: [] });
    expect(saturday.map((d) => [d.chore.id, d.memberId])).toEqual([
      ["feed", "jack"],
      ["garage", null],
    ]);
  });

  it("matches completions to the kid and day, and pool chores to whoever did them", () => {
    const completions = [
      { id: "c1", chore_id: "feed", member_id: "jack", due_date: "2027-01-09" },
      { id: "c2", chore_id: "garage", member_id: "emma", due_date: "2027-01-09" },
      { id: "c3", chore_id: "feed", member_id: "jack", due_date: "2027-01-07" },
    ];
    const saturday = choresDueOn("2027-01-09", { chores: [feed, garage], assignments, completions });
    expect(saturday.find((d) => d.chore.id === "feed")?.completion?.id).toBe("c1");
    expect(saturday.find((d) => d.chore.id === "garage")?.completion?.member_id).toBe("emma");
  });
});

describe("daysLabel and parseDays", () => {
  it("names common schedules", () => {
    expect(daysLabel([1, 3, 5])).toBe("Mon, Wed, Fri");
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(daysLabel([5, 1, 2, 3, 4])).toBe("Weekdays");
    expect(daysLabel([6, 0])).toBe("Weekends");
  });

  it("reads day checkboxes, ignoring junk", () => {
    expect(parseDays(["5", "1", "3", "1", "9", "x"])).toEqual([1, 3, 5]);
  });
});
