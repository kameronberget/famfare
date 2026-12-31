"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireFamily } from "@/lib/dal";
import { isMealSlot } from "@/lib/meals";

// Pick or un-pick a ballot option as whoever is using the device. The database
// only accepts it while voting is open and the option isn't vetoed.
export async function toggleVote(formData: FormData): Promise<{ error?: string }> {
  const ctx = await requireFamily();
  const weekId = String(formData.get("weekId") ?? "");
  const recipeId = String(formData.get("recipeId") ?? "");
  const slot = formData.get("slot");
  const pick = formData.get("pick") === "1";
  if (!weekId || !recipeId || !isMealSlot(slot)) return { error: "Something went wrong." };

  const supabase = await createClient();
  const match = {
    family_id: ctx.family.id,
    meal_week_id: weekId,
    recipe_id: recipeId,
    meal_slot: slot,
    member_id: ctx.active.id,
  };

  const { error } = pick
    ? await supabase.from("meal_votes").insert(match)
    : await supabase.from("meal_votes").delete().match(match);

  // 23505: already picked (e.g. a double tap), which is the state we wanted
  if (error && error.code !== "23505") {
    refresh();
    return { error: "Voting has closed for this meal." };
  }

  refresh();
  return {};
}
