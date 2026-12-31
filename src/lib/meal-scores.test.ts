import { describe, expect, it } from "vitest";
import { computeRecipeScores, isFamilyFavorite, plannerMeals, recencyWeight, type ScoreInput } from "./meal-scores";

const members = [
  { id: "mom", role: "parent" },
  { id: "dad", role: "parent" },
  { id: "emma", role: "child" },
  { id: "jack", role: "child" },
];

const base = (overrides: Partial<ScoreInput> = {}): ScoreInput => ({
  today: "2027-01-10",
  members,
  ratings: [],
  ballots: [],
  votes: [],
  served: [],
  ...overrides,
});

// Every member votes in the slot; `yes` lists who picked the recipe
function week(weekId: string, weekStart: string, recipes: Record<string, string[]>) {
  const ballots = Object.keys(recipes).map((recipe_id) => ({ week_id: weekId, week_start: weekStart, recipe_id, meal_slot: "dinner" }));
  const votes = Object.entries(recipes).flatMap(([recipe_id, yes]) =>
    yes.map((member_id) => ({ week_id: weekId, recipe_id, member_id, meal_slot: "dinner" })),
  );
  return { ballots, votes };
}

describe("recencyWeight", () => {
  it("halves every 180 days", () => {
    expect(recencyWeight("2027-01-10", "2027-01-10")).toBe(1);
    expect(recencyWeight("2026-07-14", "2027-01-10")).toBeCloseTo(0.5, 2);
  });
});

describe("computeRecipeScores", () => {
  it("averages ratings overall and for kids and parents", () => {
    const s = computeRecipeScores(
      base({
        ratings: [
          { recipe_id: "tacos", member_id: "mom", stars: 4, eaten_on: "2027-01-08" },
          { recipe_id: "tacos", member_id: "emma", stars: 5, eaten_on: "2027-01-08" },
          { recipe_id: "tacos", member_id: "jack", stars: 5, eaten_on: "2027-01-08" },
        ],
      }),
    ).get("tacos")!;
    expect(s.rating).toMatchObject({ average: 4.7, count: 3, kidsAverage: 5, parentsAverage: 4 });
    expect(s.score).not.toBeNull();
  });

  it("smooths a single rating toward the family average", () => {
    const s = computeRecipeScores(
      base({
        ratings: [
          { recipe_id: "new", member_id: "mom", stars: 5, eaten_on: "2027-01-09" },
          ...["a", "b", "c"].flatMap((r) =>
            members.map((m) => ({ recipe_id: r, member_id: m.id, stars: 3, eaten_on: "2027-01-05" })),
          ),
        ],
      }),
    ).get("new")!;
    expect(s.rating.average).toBe(5);
    expect(s.rating.weighted!).toBeLessThan(4);
    expect(s.confidence).toBe("early");
  });

  it("rewards meals that are routinely voted yes", () => {
    const w1 = week("w1", "2026-12-06", { pizza: ["mom", "dad", "emma", "jack"], soup: ["dad"], salad: [] });
    const w2 = week("w2", "2026-12-13", { pizza: ["mom", "emma", "jack"], soup: ["mom"], salad: ["dad"] });
    const w3 = week("w3", "2026-12-20", { pizza: ["dad", "emma", "jack"], soup: ["mom"], salad: [] });
    const scores = computeRecipeScores(
      base({ ballots: [...w1.ballots, ...w2.ballots, ...w3.ballots], votes: [...w1.votes, ...w2.votes, ...w3.votes] }),
    );
    const pizza = scores.get("pizza")!;
    const soup = scores.get("soup")!;
    expect(pizza.votes).toMatchObject({ yes: 10, chances: 12, ballots: 3 });
    expect(pizza.votes.weightedYesRate!).toBeGreaterThan(soup.votes.weightedYesRate!);
    expect(pizza.score!).toBeGreaterThan(soup.score!);
    expect(pizza.confidence).toBe("solid");
  });

  it("doesn't count members who skipped the slot against a meal", () => {
    // Only Emma voted that week
    const s = computeRecipeScores(
      base({
        ballots: [{ week_id: "w1", week_start: "2027-01-03", recipe_id: "mac", meal_slot: "dinner" }],
        votes: [{ week_id: "w1", recipe_id: "mac", member_id: "emma", meal_slot: "dinner" }],
      }),
    ).get("mac")!;
    expect(s.votes).toMatchObject({ yes: 1, chances: 1 });
  });

  it("lets recent votes count more than old ones", () => {
    const old = week("w1", "2025-06-01", { chili: ["mom", "dad", "emma", "jack"], stew: [] });
    const recent = week("w2", "2027-01-03", { chili: [], stew: ["mom", "dad", "emma", "jack"] });
    const scores = computeRecipeScores(base({ ballots: [...old.ballots, ...recent.ballots], votes: [...old.votes, ...recent.votes] }));
    expect(scores.get("stew")!.votes.weightedYesRate!).toBeGreaterThan(scores.get("chili")!.votes.weightedYesRate!);
  });

  it("tracks serving history and leaves unrated meals unscored", () => {
    const s = computeRecipeScores(
      base({ served: [{ recipe_id: "eggs", plan_date: "2027-01-02" }, { recipe_id: "eggs", plan_date: "2027-01-09" }] }),
    ).get("eggs")!;
    expect(s).toMatchObject({ score: null, confidence: "new", timesServed: 2, lastServed: "2027-01-09" });
    expect(isFamilyFavorite(s)).toBe(false);
  });

  it("calls a well-loved, well-known meal a family favorite", () => {
    const weeks = ["w1", "w2"].map((id, i) => week(id, `2027-01-0${i + 1}`, { pizza: ["mom", "dad", "emma", "jack"], other: [] }));
    const s = computeRecipeScores(
      base({
        ballots: weeks.flatMap((w) => w.ballots),
        votes: weeks.flatMap((w) => w.votes),
        ratings: members.map((m) => ({ recipe_id: "pizza", member_id: m.id, stars: 5, eaten_on: "2027-01-08" })),
      }),
    ).get("pizza")!;
    expect(isFamilyFavorite(s)).toBe(true);
  });
});

describe("plannerMeals", () => {
  it("lists meals best-loved first with recency of serving", () => {
    const w = week("w1", "2027-01-03", { pizza: ["mom", "dad", "emma", "jack"], soup: [] });
    const scores = computeRecipeScores(
      base({ ballots: w.ballots, votes: w.votes, served: [{ recipe_id: "pizza", plan_date: "2027-01-06" }] }),
    );
    const meals = plannerMeals(
      [
        { id: "new", title: "New dish", meal_slots: ["dinner"], tags: [] },
        { id: "soup", title: "Soup", meal_slots: ["dinner"], tags: [] },
        { id: "pizza", title: "Pizza", meal_slots: ["dinner"], tags: ["kid-favorite"] },
      ],
      scores,
      "2027-01-10",
    );
    expect(meals.map((m) => m.id)).toEqual(["pizza", "soup", "new"]);
    expect(meals[0]).toMatchObject({ title: "Pizza", times_served: 1, days_since_served: 4 });
    expect(meals[2]).toMatchObject({ score: null, confidence: "new", days_since_served: null });
  });
});
