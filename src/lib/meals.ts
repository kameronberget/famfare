export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;

export type MealSlot = (typeof MEAL_SLOTS)[number];

export const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export const SLOT_EMOJI: Record<MealSlot, string> = {
  breakfast: "🥞",
  lunch: "🥪",
  dinner: "🍽️",
  snack: "🍎",
};

export function isMealSlot(value: unknown): value is MealSlot {
  return typeof value === "string" && (MEAL_SLOTS as readonly string[]).includes(value);
}

// Order slots the way a day runs
export function sortSlots<T extends string>(slots: T[]): T[] {
  return [...slots].sort(
    (a, b) => MEAL_SLOTS.indexOf(a as MealSlot) - MEAL_SLOTS.indexOf(b as MealSlot),
  );
}

export function totalMinutes(recipe: { prep_minutes: number | null; cook_minutes: number | null }) {
  const total = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0);
  return total > 0 ? total : null;
}
