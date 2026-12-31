import "server-only";
import { createClient } from "@/lib/supabase/server";
import { withPhotoUrls } from "@/lib/data/recipes";
import type { MealSlot } from "@/lib/meals";

export type MealWeek = {
  id: string;
  week_start: string;
  status: "draft" | "voting" | "planned" | "locked";
  voting_closes_at: string | null;
  finalized_at: string | null;
};

export type BallotOption = {
  option_id: string;
  recipe_id: string;
  meal_slot: MealSlot;
  title: string;
  photoUrl: string | null;
  tags: string[];
  vote_count: number;
  voter_member_ids: string[];
  vetoed: boolean;
  veto_reason: string | null;
};

export type PlanEntry = {
  plan_date: string;
  meal_slot: MealSlot;
  recipe_id: string | null;
  custom_label: string | null;
  title: string;
};

const WEEK_COLUMNS = "id, week_start, status, voting_closes_at, finalized_at";

// Voting is open until a parent closes it or the close time passes
export function isVotingOpen(week: MealWeek, now = new Date()) {
  return (
    week.status === "voting" &&
    (week.voting_closes_at === null || new Date(week.voting_closes_at) > now)
  );
}

export async function getWeek(familyId: string, weekStart: string): Promise<MealWeek | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("meal_weeks")
    .select(WEEK_COLUMNS)
    .eq("family_id", familyId)
    .eq("week_start", weekStart)
    .maybeSingle();
  return data as MealWeek | null;
}

// Current and upcoming weeks, soonest first
export async function getUpcomingWeeks(familyId: string, fromWeekStart: string): Promise<MealWeek[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("meal_weeks")
    .select(WEEK_COLUMNS)
    .eq("family_id", familyId)
    .gte("week_start", fromWeekStart)
    .order("week_start")
    .limit(3);
  return (data ?? []) as MealWeek[];
}

export async function getBallot(weekId: string): Promise<BallotOption[]> {
  const supabase = await createClient();
  const { data: tallies } = await supabase
    .from("meal_week_option_tallies")
    .select("option_id, recipe_id, meal_slot, vote_count, voter_member_ids, vetoed_at, veto_reason")
    .eq("meal_week_id", weekId);
  if (!tallies?.length) return [];

  const { data: recipes } = await supabase
    .from("recipes")
    .select("id, title, tags, image_url")
    .in("id", [...new Set(tallies.map((t) => t.recipe_id!))]);
  const byId = new Map((await withPhotoUrls(recipes ?? [])).map((r) => [r.id, r]));

  return tallies
    .map((t) => {
      const recipe = byId.get(t.recipe_id!);
      return {
        option_id: t.option_id!,
        recipe_id: t.recipe_id!,
        meal_slot: t.meal_slot as MealSlot,
        title: recipe?.title ?? "Recipe",
        photoUrl: recipe?.photoUrl ?? null,
        tags: recipe?.tags ?? [],
        vote_count: t.vote_count ?? 0,
        voter_member_ids: t.voter_member_ids ?? [],
        vetoed: t.vetoed_at !== null,
        veto_reason: t.veto_reason,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function getPlanEntries(weekId: string): Promise<PlanEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("meal_plan_entries")
    .select("plan_date, meal_slot, recipe_id, custom_label, recipes(title)")
    .eq("meal_week_id", weekId)
    .order("plan_date");
  return (data ?? []).map((e) => ({
    plan_date: e.plan_date,
    meal_slot: e.meal_slot as MealSlot,
    recipe_id: e.recipe_id,
    custom_label: e.custom_label,
    title: e.recipes?.title ?? e.custom_label ?? "",
  }));
}
