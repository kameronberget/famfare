import "server-only";
import { cache } from "react";
import { computeRecipeScores, type RecipeScore } from "@/lib/meal-scores";
import { allRows } from "@/lib/data/paging";
import { createClient } from "@/lib/supabase/server";
import { addDays, todayIn } from "@/lib/weeks";

// Two years of history; at a 180-day half-life, older votes barely count
const HISTORY_DAYS = 730;

// Scores for every meal the family has rated, voted on or eaten. Cached per
// request, so a page and its parts can share one computation.
export const getRecipeScores = cache(
  async (family: { id: string; timezone: string }, members: { id: string; role: string }[]): Promise<Map<string, RecipeScore>> => {
    const supabase = await createClient();
    const today = todayIn(family.timezone);
    const since = addDays(today, -HISTORY_DAYS);

    const [ratings, ballots, votes, served] = await Promise.all([
      allRows((from, to) =>
        supabase
          .from("meal_ratings")
          .select("id, recipe_id, member_id, stars, meal_plan_entries!inner(plan_date)")
          .eq("family_id", family.id)
          .gte("meal_plan_entries.plan_date", since)
          .order("id")
          .range(from, to),
      ),
      // Only weeks whose voting is over, so a half-finished ballot doesn't count
      allRows((from, to) =>
        supabase
          .from("meal_week_options")
          .select("id, meal_week_id, recipe_id, meal_slot, meal_weeks!inner(week_start, status)")
          .eq("family_id", family.id)
          .is("vetoed_at", null)
          .in("meal_weeks.status", ["planned", "locked"])
          .gte("meal_weeks.week_start", since)
          .order("id")
          .range(from, to),
      ),
      allRows((from, to) =>
        supabase
          .from("meal_votes")
          .select("id, meal_week_id, recipe_id, member_id, meal_slot")
          .eq("family_id", family.id)
          .gte("created_at", `${since}T00:00:00Z`)
          .order("id")
          .range(from, to),
      ),
      allRows((from, to) =>
        supabase
          .from("meal_plan_entries")
          .select("id, recipe_id, plan_date")
          .eq("family_id", family.id)
          .not("recipe_id", "is", null)
          .gte("plan_date", since)
          .lte("plan_date", today)
          .order("id")
          .range(from, to),
      ),
    ]);

    return computeRecipeScores({
      today,
      members,
      ratings: ratings.map((r) => ({
        recipe_id: r.recipe_id,
        member_id: r.member_id,
        stars: r.stars,
        eaten_on: r.meal_plan_entries.plan_date,
      })),
      ballots: ballots.map((b) => ({
        week_id: b.meal_week_id,
        week_start: b.meal_weeks.week_start,
        recipe_id: b.recipe_id,
        meal_slot: b.meal_slot,
      })),
      votes: votes.map((v) => ({ week_id: v.meal_week_id, recipe_id: v.recipe_id, member_id: v.member_id, meal_slot: v.meal_slot })),
      served: served.map((s) => ({ recipe_id: s.recipe_id!, plan_date: s.plan_date })),
    });
  },
);
