import { describe, expect, it } from "vitest";
import { voteReminder } from "./reminders";

const week = { id: "w1", week_start: "2026-12-27" };

describe("voteReminder", () => {
  it("names who still needs to vote", () => {
    expect(voteReminder(week, ["Leo"])?.body).toBe("Leo hasn't picked meals for the week of dec 27 yet.");
    expect(voteReminder(week, ["Maya", "Leo"])?.body).toBe("Maya and Leo haven't picked meals for the week of dec 27 yet.");
    expect(voteReminder(week, ["Ava", "Maya", "Leo"])?.body).toContain("Ava, Maya and Leo haven't");
    expect(voteReminder(week, ["A", "B", "C", "D"])?.body).toContain("4 people haven't");
  });

  it("links to the ballot and replaces the vote-open notification", () => {
    expect(voteReminder(week, ["Leo"])).toMatchObject({ url: "/vote", tag: "vote-w1" });
  });

  it("stays quiet when everyone has voted", () => {
    expect(voteReminder(week, [])).toBeNull();
  });
});
