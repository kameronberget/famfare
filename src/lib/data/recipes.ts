import "server-only";
import { createClient } from "@/lib/supabase/server";
import { sortSlots, type MealSlot } from "@/lib/meals";

export const PHOTO_BUCKET = "recipe-photos";

export type RecipeSummary = {
  id: string;
  title: string;
  meal_slots: MealSlot[];
  tags: string[];
  prep_minutes: number | null;
  cook_minutes: number | null;
  image_url: string | null;
  photoUrl: string | null;
  extraction_status: string;
};

export type RecipeDetail = RecipeSummary & {
  description: string | null;
  servings: number | null;
  instructions: { step: number; text: string }[];
  source_url: string | null;
  source_name: string | null;
  ingredients: {
    id: string;
    raw_text: string;
    is_optional: boolean;
    canonical_ingredient_id: string | null;
    quantity: number | null;
    unit: string | null;
    preparation: string | null;
  }[];
};

const SUMMARY_COLUMNS = "id, title, meal_slots, tags, prep_minutes, cook_minutes, image_url, extraction_status";

// image_url is either a path in the private photo bucket or an external URL
export async function withPhotoUrls<T extends { image_url: string | null }>(
  rows: T[],
): Promise<(T & { photoUrl: string | null })[]> {
  const paths = rows
    .map((r) => r.image_url)
    .filter((p): p is string => Boolean(p) && !/^https?:\/\//.test(p!));
  const signed = new Map<string, string>();

  if (paths.length > 0) {
    const supabase = await createClient();
    const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
    }
  }

  return rows.map((r) => ({
    ...r,
    photoUrl: !r.image_url
      ? null
      : /^https?:\/\//.test(r.image_url)
        ? r.image_url
        : (signed.get(r.image_url) ?? null),
  }));
}

function normalize<T extends { meal_slots: string[] }>(row: T) {
  return { ...row, meal_slots: sortSlots(row.meal_slots) as MealSlot[] };
}

export async function listRecipes(familyId: string): Promise<RecipeSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("recipes")
    .select(SUMMARY_COLUMNS)
    .eq("family_id", familyId)
    .is("archived_at", null)
    .order("title");
  return withPhotoUrls((data ?? []).map(normalize));
}

export async function getRecipe(familyId: string, id: string): Promise<RecipeDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("recipes")
    .select(
      `${SUMMARY_COLUMNS}, description, servings, instructions, source_url, source_name,
       recipe_ingredients(id, raw_text, is_optional, canonical_ingredient_id, quantity, unit, preparation, sort_order)`,
    )
    .eq("family_id", familyId)
    .eq("id", id)
    .is("archived_at", null)
    .order("sort_order", { referencedTable: "recipe_ingredients" })
    .maybeSingle();
  if (!data) return null;

  const { recipe_ingredients, ...recipe } = data;
  const [withPhoto] = await withPhotoUrls([normalize(recipe)]);
  return {
    ...withPhoto,
    instructions: Array.isArray(recipe.instructions)
      ? (recipe.instructions as { step: number; text: string }[])
      : [],
    ingredients: recipe_ingredients.map((i) => ({ ...i, quantity: i.quantity === null ? null : Number(i.quantity) })),
  };
}
