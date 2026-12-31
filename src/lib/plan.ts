import type { MealSlot } from "./meals";
import { addDays } from "./weeks";

export type TalliedOption = {
  recipe_id: string;
  title: string;
  meal_slot: MealSlot;
  vote_count: number;
  vetoed: boolean;
};

export type SlotSuggestion = {
  slot: MealSlot;
  // Recipe per day (in the order of `days`), or null when there aren't enough winners
  picks: (string | null)[];
  // Options tied at the cut-off, for the parent to break
  tie: { vote_count: number; titles: string[] } | null;
};

// Most votes wins per slot: the top-voted options fill the week's days in order,
// each used once. Vetoed options and options with no votes are left out; days
// without a winner stay open for the parent.
export function suggestPlan(
  options: TalliedOption[],
  slots: MealSlot[],
  dayCount: number,
): SlotSuggestion[] {
  return slots.map((slot) => {
    const ranked = options
      .filter((o) => o.meal_slot === slot && !o.vetoed && o.vote_count > 0)
      .sort((a, b) => b.vote_count - a.vote_count || a.title.localeCompare(b.title));

    const winners = ranked.slice(0, dayCount);
    const picks = Array.from({ length: dayCount }, (_, i) => winners[i]?.recipe_id ?? null);

    // A tie matters only when it straddles the cut-off
    let tie: SlotSuggestion["tie"] = null;
    if (ranked.length > dayCount) {
      const cutoff = ranked[dayCount - 1].vote_count;
      if (ranked[dayCount].vote_count === cutoff) {
        tie = {
          vote_count: cutoff,
          titles: ranked.filter((o) => o.vote_count === cutoff).map((o) => o.title),
        };
      }
    }

    return { slot, picks, tie };
  });
}

// Parents can plan this week and this many weeks after it
export const PLAN_WEEKS_AHEAD = 4;

// Week starts (YYYY-MM-DD) that can be planned: this week, then the next few
export function planningWeeks(thisWeek: string) {
  return Array.from({ length: PLAN_WEEKS_AHEAD + 1 }, (_, i) => addDays(thisWeek, 7 * i));
}

type CopyableEntry = { plan_date: string; meal_slot: string; recipe_id: string | null; custom_label: string | null; servings?: number | null };

// The same meals on the same weekdays of another week
export function copyEntriesToWeek<T extends CopyableEntry>(entries: T[], fromWeekStart: string, toWeekStart: string) {
  const shift = Math.round((Date.parse(`${toWeekStart}T00:00:00Z`) - Date.parse(`${fromWeekStart}T00:00:00Z`)) / 86_400_000);
  return entries.map((e) => ({
    plan_date: addDays(e.plan_date, shift),
    meal_slot: e.meal_slot,
    recipe_id: e.recipe_id,
    custom_label: e.recipe_id ? null : e.custom_label,
    servings: e.servings ?? null,
  }));
}
