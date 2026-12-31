"use server";

import { refresh } from "next/cache";
import { requireFamily } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

// Rate a meal from the past week as whoever is using the device. The database
// only accepts it for that family's meals served in the last 7 days.
export async function rateMeal(formData: FormData): Promise<{ error?: string }> {
  const ctx = await requireFamily();
  const entryId = String(formData.get("entryId") ?? "");
  const recipeId = String(formData.get("recipeId") ?? "");
  const stars = Number(formData.get("stars"));
  if (!entryId || !recipeId || !Number.isInteger(stars) || stars < 1 || stars > 5) return { error: "Something went wrong." };

  const supabase = await createClient();
  // Change an existing rating, or add one (members may only update the stars)
  const { data: updated, error: updateError } = await supabase
    .from("meal_ratings")
    .update({ stars })
    .eq("meal_plan_entry_id", entryId)
    .eq("member_id", ctx.active.id)
    .select("id");
  let error = updateError;
  if (!error && (updated ?? []).length === 0) {
    ({ error } = await supabase.from("meal_ratings").insert({
      family_id: ctx.family.id,
      meal_plan_entry_id: entryId,
      recipe_id: recipeId,
      member_id: ctx.active.id,
      stars,
    }));
  }

  refresh();
  return error ? { error: "That meal can't be rated anymore." } : {};
}
