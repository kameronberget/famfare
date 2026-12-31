// How much the family likes each meal, from two signals:
//   - star ratings (1–5) given after eating it, by kids and parents
//   - votes: how often people vote "yes" when it's on the ballot
// Both are weighted toward recent weeks (tastes change) and smoothed toward
// the family's own average, so one 5-star rating doesn't make a meal the top
// pick and a meal that's always voted for rises steadily. Pure, for testing;
// the AI meal planner uses these scores to favor what the family enjoys.

export type ScoreInput = {
  // Family-local date (YYYY-MM-DD) to measure ages from
  today: string;
  members: { id: string; role: string }[];
  // One per member per serving, dated by when the meal was eaten
  ratings: { recipe_id: string; member_id: string; stars: number; eaten_on: string }[];
  // Un-vetoed ballot options from weeks whose voting is over
  ballots: { week_id: string; week_start: string; recipe_id: string; meal_slot: string }[];
  // Each row is one member's "yes" for a recipe in a week's slot
  votes: { week_id: string; recipe_id: string; member_id: string; meal_slot: string }[];
  served: { recipe_id: string; plan_date: string }[];
};

export type RecipeScore = {
  // 0–100; null until the family has rated or voted on it
  score: number | null;
  // How much the score rests on: new (nothing yet), early (a little), solid
  confidence: "new" | "early" | "solid";
  rating: {
    // Plain averages, for display
    average: number | null;
    count: number;
    kidsAverage: number | null;
    parentsAverage: number | null;
    // Recency-weighted and smoothed toward the family average
    weighted: number | null;
  };
  votes: {
    yes: number;
    // Times someone who voted in that slot could have picked it
    chances: number;
    // Share of yes when it was on the ballot, recency-weighted and smoothed
    weightedYesRate: number | null;
    // Ballots it has been on
    ballots: number;
  };
  timesServed: number;
  lastServed: string | null;
};

// A rating or vote from six months ago counts half as much as one from today
export const HALF_LIFE_DAYS = 180;
// The family average counts as this many ratings / voting chances
const RATING_PRIOR_WEIGHT = 2;
const VOTE_PRIOR_WEIGHT = 4;
// Ratings matter a bit more than votes: they come after actually eating it
const RATING_SHARE = 0.6;
const DEFAULT_RATING = 3.5;
const DEFAULT_YES_RATE = 0.5;

function daysBetween(from: string, to: string) {
  return Math.max(0, (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function recencyWeight(date: string, today: string) {
  return 0.5 ** (daysBetween(date, today) / HALF_LIFE_DAYS);
}

function mean(values: number[]) {
  return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);
const round2 = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

type Totals = { weight: number; sum: number };

export function computeRecipeScores(input: ScoreInput): Map<string, RecipeScore> {
  const role = new Map(input.members.map((m) => [m.id, m.role]));
  const recipeIds = new Set([
    ...input.ratings.map((r) => r.recipe_id),
    ...input.ballots.map((b) => b.recipe_id),
    ...input.served.map((s) => s.recipe_id),
  ]);

  // Ratings, weighted by how recently the meal was eaten
  const ratingTotals = new Map<string, Totals>();
  const ratingLists = new Map<string, { stars: number; role: string | undefined }[]>();
  let familyRating: Totals = { weight: 0, sum: 0 };
  for (const r of input.ratings) {
    const w = recencyWeight(r.eaten_on, input.today);
    const t = ratingTotals.get(r.recipe_id) ?? { weight: 0, sum: 0 };
    ratingTotals.set(r.recipe_id, { weight: t.weight + w, sum: t.sum + w * r.stars });
    familyRating = { weight: familyRating.weight + w, sum: familyRating.sum + w * r.stars };
    ratingLists.set(r.recipe_id, [...(ratingLists.get(r.recipe_id) ?? []), { stars: r.stars, role: role.get(r.member_id) }]);
  }
  const ratingPrior = familyRating.weight > 0 ? familyRating.sum / familyRating.weight : DEFAULT_RATING;

  // Votes: each ballot appearance offers a "yes" to everyone who voted in that
  // week's slot. Members who skipped the slot entirely don't count against it.
  const slotKey = (week: string, slot: string) => `${week}|${slot}`;
  const slotVoters = new Map<string, Set<string>>();
  const yesBy = new Map<string, Set<string>>();
  for (const v of input.votes) {
    const key = slotKey(v.week_id, v.meal_slot);
    slotVoters.set(key, (slotVoters.get(key) ?? new Set()).add(v.member_id));
    const yesKey = `${key}|${v.recipe_id}`;
    yesBy.set(yesKey, (yesBy.get(yesKey) ?? new Set()).add(v.member_id));
  }
  const voteTotals = new Map<string, Totals & { yes: number; chances: number; ballots: number }>();
  let familyVotes: Totals = { weight: 0, sum: 0 };
  for (const b of input.ballots) {
    const voters = slotVoters.get(slotKey(b.week_id, b.meal_slot));
    const t = voteTotals.get(b.recipe_id) ?? { weight: 0, sum: 0, yes: 0, chances: 0, ballots: 0 };
    t.ballots += 1;
    if (voters && voters.size > 0) {
      const yes = yesBy.get(`${slotKey(b.week_id, b.meal_slot)}|${b.recipe_id}`)?.size ?? 0;
      const w = recencyWeight(b.week_start, input.today);
      t.weight += w * voters.size;
      t.sum += w * yes;
      t.yes += yes;
      t.chances += voters.size;
      familyVotes = { weight: familyVotes.weight + w * voters.size, sum: familyVotes.sum + w * yes };
    }
    voteTotals.set(b.recipe_id, t);
  }
  const votePrior = familyVotes.weight > 0 ? familyVotes.sum / familyVotes.weight : DEFAULT_YES_RATE;

  const servedBy = new Map<string, string[]>();
  for (const s of input.served) servedBy.set(s.recipe_id, [...(servedBy.get(s.recipe_id) ?? []), s.plan_date]);

  const scores = new Map<string, RecipeScore>();
  for (const id of recipeIds) {
    const list = ratingLists.get(id) ?? [];
    const rt = ratingTotals.get(id);
    const vt = voteTotals.get(id);
    const hasRatings = list.length > 0;
    const hasVotes = Boolean(vt && vt.chances > 0);

    const weightedRating = hasRatings
      ? (RATING_PRIOR_WEIGHT * ratingPrior + rt!.sum) / (RATING_PRIOR_WEIGHT + rt!.weight)
      : null;
    const weightedYes = hasVotes ? (VOTE_PRIOR_WEIGHT * votePrior + vt!.sum) / (VOTE_PRIOR_WEIGHT + vt!.weight) : null;

    // Missing signals fall back to the family average, so a meal is judged on what's known
    const score =
      hasRatings || hasVotes
        ? Math.round(
            100 *
              (RATING_SHARE * (((weightedRating ?? ratingPrior) - 1) / 4) + (1 - RATING_SHARE) * (weightedYes ?? votePrior)),
          )
        : null;
    const evidence = list.length + (vt?.chances ?? 0);
    const dates = servedBy.get(id) ?? [];

    scores.set(id, {
      score,
      confidence: evidence === 0 ? "new" : evidence < 6 ? "early" : "solid",
      rating: {
        average: round1(mean(list.map((r) => r.stars))),
        count: list.length,
        kidsAverage: round1(mean(list.filter((r) => r.role === "child").map((r) => r.stars))),
        parentsAverage: round1(mean(list.filter((r) => r.role === "parent").map((r) => r.stars))),
        weighted: round2(weightedRating),
      },
      votes: {
        yes: vt?.yes ?? 0,
        chances: vt?.chances ?? 0,
        weightedYesRate: round2(weightedYes),
        ballots: vt?.ballots ?? 0,
      },
      timesServed: dates.length,
      lastServed: dates.length > 0 ? dates.reduce((a, b) => (a > b ? a : b)) : null,
    });
  }
  return scores;
}

// "Family favorite" once there's enough to go on
export function isFamilyFavorite(score: RecipeScore | undefined) {
  return Boolean(score && score.score !== null && score.score >= 75 && score.confidence === "solid");
}

export type PlannerMeal = {
  id: string;
  title: string;
  slots: string[];
  tags: string[];
  score: number | null;
  confidence: RecipeScore["confidence"];
  stars: number | null;
  kids_stars: number | null;
  yes_rate: number | null;
  times_served: number;
  days_since_served: number | null;
};

// What the AI meal planner sees for each meal: compact, model-friendly fields,
// best-loved first. It should lean on high scores, mix in "new" meals now and
// then, and avoid repeating something served in the last week or two.
export function plannerMeals(
  recipes: { id: string; title: string; meal_slots: string[]; tags: string[] }[],
  scores: Map<string, RecipeScore>,
  today: string,
): PlannerMeal[] {
  return recipes
    .map((r) => {
      const s = scores.get(r.id);
      return {
        id: r.id,
        title: r.title,
        slots: r.meal_slots,
        tags: r.tags,
        score: s?.score ?? null,
        confidence: s?.confidence ?? "new",
        stars: s?.rating.weighted ?? null,
        kids_stars: s?.rating.kidsAverage ?? null,
        yes_rate: s?.votes.weightedYesRate ?? null,
        times_served: s?.timesServed ?? 0,
        days_since_served: s?.lastServed ? Math.round(daysBetween(s.lastServed, today)) : null,
      };
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}
