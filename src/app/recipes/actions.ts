"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireParentMode } from "@/lib/dal";
import { PHOTO_BUCKET } from "@/lib/data/recipes";
import { replaceIngredients } from "@/lib/data/recipe-ingredients";
import { isMealSlot } from "@/lib/meals";
import type { FormState } from "@/components/form";

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function optionalNumber(formData: FormData, key: string): number | null | "invalid" {
  const value = text(formData, key);
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : "invalid";
}

function lines(value: string) {
  return value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

export async function saveRecipe(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const id = text(formData, "id") || null;
  const title = text(formData, "title");
  const slots = formData.getAll("meal_slots").filter(isMealSlot);
  const servings = optionalNumber(formData, "servings");
  const prep = optionalNumber(formData, "prep_minutes");
  const cook = optionalNumber(formData, "cook_minutes");
  const photo = formData.get("photo");

  if (!title) return { error: "Give the recipe a name." };
  if (slots.length === 0) return { error: "Pick at least one meal: breakfast, lunch, dinner or snack." };
  if (servings === "invalid" || prep === "invalid" || cook === "invalid") {
    return { error: "Servings and times must be numbers." };
  }
  if (servings === 0) return { error: "Servings must be more than zero." };
  const hasNewPhoto = photo instanceof File && photo.size > 0;
  if (hasNewPhoto && !PHOTO_TYPES[photo.type]) return { error: "Photos must be JPEG, PNG, WebP or HEIC." };
  if (hasNewPhoto && photo.size > MAX_PHOTO_BYTES) return { error: "Photos must be 5 MB or smaller." };

  const steps = lines(text(formData, "instructions")).map((line, i) => ({
    step: i + 1,
    text: line.replace(/^\d+[.)]\s*/, ""),
  }));
  const tags = [...new Set(text(formData, "tags").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];

  const fields = {
    title,
    description: text(formData, "description") || null,
    meal_slots: slots,
    servings,
    prep_minutes: prep,
    cook_minutes: cook,
    tags,
    instructions: steps,
    source_url: text(formData, "source_url") || null,
    // Saving the form confirms an imported recipe's details
    extraction_status: "done",
  };

  const supabase = await createClient();
  let recipeId = id;
  let previousImage: string | null = null;

  if (recipeId) {
    const { data: existing } = await supabase
      .from("recipes")
      .select("image_url")
      .eq("id", recipeId)
      .eq("family_id", ctx.family.id)
      .maybeSingle();
    if (!existing) return { error: "That recipe no longer exists." };
    previousImage = existing.image_url;

    const { error } = await supabase.from("recipes").update(fields).eq("id", recipeId);
    if (error) return { error: "Couldn't save the recipe." };
  } else {
    const { data, error } = await supabase
      .from("recipes")
      .insert({ ...fields, family_id: ctx.family.id, created_by_member_id: ctx.me.id })
      .select("id")
      .single();
    if (error || !data) return { error: "Couldn't save the recipe." };
    recipeId = data.id;
  }

  // Ingredients: replace the list, parsing each line and matching the dictionary
  const { error: ingredientError } = await replaceIngredients(
    supabase,
    ctx.family.id,
    recipeId!,
    lines(text(formData, "ingredients")),
  );
  if (ingredientError) return { error: "The recipe saved, but its ingredients didn't. Try again." };

  // Photo: upload the new one, or remove the old one when asked
  const removePhoto = formData.get("remove_photo") === "on";
  let imageUrl = previousImage;
  if (hasNewPhoto) {
    const path = `${ctx.family.id}/${recipeId}/${crypto.randomUUID()}.${PHOTO_TYPES[photo.type]}`;
    const { error } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(path, photo, { contentType: photo.type });
    if (error) return { error: "The recipe saved, but the photo didn't upload." };
    imageUrl = path;
  } else if (removePhoto) {
    imageUrl = null;
  }

  if (imageUrl !== previousImage) {
    await supabase.from("recipes").update({ image_url: imageUrl }).eq("id", recipeId);
    if (previousImage && !/^https?:\/\//.test(previousImage)) {
      await supabase.storage.from(PHOTO_BUCKET).remove([previousImage]);
    }
  }

  redirect(`/recipes/${recipeId}`);
}

// Archive rather than delete, so past ballots and plans still show the recipe
export async function archiveRecipe(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("recipes")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", text(formData, "id"))
    .eq("family_id", ctx.family.id);
  refresh();
  redirect("/recipes");
}
