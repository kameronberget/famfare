import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { matchCanonical, parseIngredientLine } from "@/lib/ingredients";

// Replace a recipe's ingredients from free-text lines: each line is parsed
// (amount, unit, base quantity) and matched to the canonical dictionary.
// Shared by manual entry and AI import.
export async function replaceIngredients(
  supabase: SupabaseClient<Database>,
  familyId: string,
  recipeId: string,
  lines: string[],
): Promise<{ error: boolean }> {
  const { data: dictionary } = await supabase.from("canonical_ingredients").select("id, name, aliases");
  const parsed = lines.map(parseIngredientLine).filter((p) => p !== null);

  await supabase.from("recipe_ingredients").delete().eq("recipe_id", recipeId);
  if (parsed.length === 0) return { error: false };

  const { error } = await supabase.from("recipe_ingredients").insert(
    parsed.map((p, i) => ({
      family_id: familyId,
      recipe_id: recipeId,
      canonical_ingredient_id: matchCanonical(p.name, dictionary ?? [])?.id ?? null,
      raw_text: p.raw_text,
      quantity: p.quantity,
      unit: p.unit,
      unit_kind: p.unit_kind,
      quantity_base: p.quantity_base,
      preparation: p.preparation,
      is_optional: p.is_optional,
      sort_order: i,
    })),
  );
  return { error: Boolean(error) };
}
