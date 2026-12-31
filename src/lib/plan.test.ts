import { describe, expect, it } from "vitest";
import { copyEntriesToWeek, planningWeeks, suggestPlan, type TalliedOption } from "./plan";

const option = (recipe_id: string, vote_count: number, extra: Partial<TalliedOption> = {}): TalliedOption => ({
  recipe_id,
  title: recipe_id,
  meal_slot: "dinner",
  vote_count,
  vetoed: false,
  ...extra,
});

describe("suggestPlan", () => {
  it("fills days with the most-voted options, each once", () => {
    const [dinner] = suggestPlan([option("tacos", 3), option("ziti", 1), option("soup", 2)], ["dinner"], 4);
    expect(dinner.picks).toEqual(["tacos", "soup", "ziti", null]);
    expect(dinner.tie).toBeNull();
  });

  it("leaves out vetoed and unvoted options", () => {
    const [dinner] = suggestPlan(
      [option("tacos", 3, { vetoed: true }), option("ziti", 0), option("soup", 1)],
      ["dinner"],
      2,
    );
    expect(dinner.picks).toEqual(["soup", null]);
  });

  it("flags a tie at the cut-off", () => {
    const [dinner] = suggestPlan([option("tacos", 3), option("ziti", 2), option("soup", 2)], ["dinner"], 2);
    expect(dinner.picks).toEqual(["tacos", "soup"]);
    expect(dinner.tie).toEqual({ vote_count: 2, titles: ["soup", "ziti"] });
  });

  it("keeps slots separate", () => {
    const result = suggestPlan(
      [option("tacos", 1), option("pancakes", 2, { meal_slot: "breakfast" })],
      ["breakfast", "dinner"],
      1,
    );
    expect(result.map((s) => s.picks)).toEqual([["pancakes"], ["tacos"]]);
  });
});

describe("planningWeeks", () => {
  it("covers this week and the next four", () => {
    expect(planningWeeks("2027-01-03")).toEqual(["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"]);
  });
});

describe("copyEntriesToWeek", () => {
  it("puts each meal on the same weekday of the target week", () => {
    const copied = copyEntriesToWeek(
      [
        { plan_date: "2027-01-04", meal_slot: "dinner", recipe_id: "tacos", custom_label: null, servings: 4 },
        { plan_date: "2027-01-08", meal_slot: "dinner", recipe_id: null, custom_label: "Eating out" },
      ],
      "2027-01-03",
      "2027-01-17",
    );
    expect(copied).toEqual([
      { plan_date: "2027-01-18", meal_slot: "dinner", recipe_id: "tacos", custom_label: null, servings: 4 },
      { plan_date: "2027-01-22", meal_slot: "dinner", recipe_id: null, custom_label: "Eating out", servings: null },
    ]);
  });
});
