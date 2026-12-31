"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireParentMode } from "@/lib/dal";
import { aiImportAllowance } from "@/lib/data/ai-imports";
import { replaceIngredients } from "@/lib/data/recipe-ingredients";
import { extractRecipeWithClaude, isClaudeConfigured, RecipeExtractionError, type ClaudeSource } from "@/lib/recipe-import/claude";
import { fetchPublicPage, PageFetchError } from "@/lib/recipe-import/fetch-page";
import { extractJsonLdRecipe, htmlToText, pageSourceName } from "@/lib/recipe-import/jsonld";
import type { ImportResult } from "@/lib/recipe-import/schema";

export type ImportState = { error?: string } | undefined;

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

class ImportError extends Error {}

// Claude reads pages without recipe markup, pasted text and photos. It costs
// money per call, so free-plan families get a monthly allowance.
async function readWithClaude(familyId: string, source: ClaudeSource): Promise<ImportResult> {
  if (!isClaudeConfigured()) {
    throw new ImportError("Reading photos and plain text isn't set up yet. Links from most recipe sites still work.");
  }
  const { used, limit } = await aiImportAllowance(familyId);
  if (limit !== null && used >= limit) {
    throw new ImportError(
      `You've used all ${limit} smart imports this month. Links from most recipe sites still work, or upgrade to Family Pro for unlimited imports.`,
    );
  }
  const { recipe, model, usage } = await extractRecipeWithClaude(source);
  return { recipe, method: "ai", sourceName: null, imageUrl: null, model, usage };
}

async function importFromUrl(familyId: string, rawUrl: string): Promise<ImportResult & { url: string }> {
  const { html, url } = await fetchPublicPage(rawUrl);
  const sourceName = pageSourceName(html, url);

  // Most recipe sites publish schema.org Recipe data: exact, and no AI needed
  const structured = extractJsonLdRecipe(html);
  if (structured) return { ...structured, method: "jsonld", sourceName, url };

  const text = htmlToText(html);
  if (text.length < 150) throw new ImportError("We couldn't find a recipe on that page.");
  const result = await readWithClaude(familyId, { kind: "text", text, sourceUrl: url });
  return { ...result, sourceName, url };
}

export async function importRecipe(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const ctx = await requireParentMode();
  const mode = String(formData.get("mode") ?? "");

  let result: ImportResult;
  let sourceType: "url" | "photo" | "import";
  let sourceUrl: string | null = null;

  try {
    if (mode === "url") {
      const url = String(formData.get("url") ?? "").trim();
      if (!url) return { error: "Paste a link to a recipe." };
      const fromUrl = await importFromUrl(ctx.family.id, url);
      result = fromUrl;
      sourceType = "url";
      sourceUrl = fromUrl.url;
    } else if (mode === "text") {
      const text = String(formData.get("text") ?? "").trim();
      if (text.length < 40) return { error: "Paste the whole recipe: ingredients and steps." };
      result = await readWithClaude(ctx.family.id, { kind: "text", text: text.slice(0, 60_000) });
      sourceType = "import";
    } else if (mode === "photo") {
      const photo = formData.get("photo");
      if (!(photo instanceof File) || photo.size === 0) return { error: "Take or choose a photo of the recipe." };
      const mediaType = PHOTO_TYPES.find((t) => t === photo.type);
      if (!mediaType) return { error: "Use a JPEG, PNG or WebP photo." };
      if (photo.size > MAX_PHOTO_BYTES) return { error: "That photo is too large. Try one under 5 MB." };
      const base64 = Buffer.from(await photo.arrayBuffer()).toString("base64");
      result = await readWithClaude(ctx.family.id, { kind: "image", base64, mediaType });
      sourceType = "photo";
    } else {
      return { error: "Choose how to import the recipe." };
    }
  } catch (err) {
    if (err instanceof ImportError || err instanceof PageFetchError || err instanceof RecipeExtractionError) {
      return { error: err.message };
    }
    throw err;
  }

  const { recipe } = result;
  const supabase = await createClient();
  const { data: saved, error } = await supabase
    .from("recipes")
    .insert({
      family_id: ctx.family.id,
      title: recipe.title.slice(0, 120) || "Imported recipe",
      description: recipe.description,
      servings: recipe.servings && recipe.servings > 0 ? recipe.servings : null,
      prep_minutes: recipe.prep_minutes !== null && recipe.prep_minutes >= 0 ? recipe.prep_minutes : null,
      cook_minutes: recipe.cook_minutes !== null && recipe.cook_minutes >= 0 ? recipe.cook_minutes : null,
      meal_slots: recipe.meal_slots.length > 0 ? [...new Set(recipe.meal_slots)] : ["dinner"],
      tags: [...new Set(recipe.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 4),
      instructions: recipe.steps.map((text, i) => ({ step: i + 1, text })),
      image_url: result.imageUrl,
      source_type: sourceType,
      source_url: sourceUrl,
      source_name: result.sourceName,
      // Untouched extraction plus how it was made, for re-normalizing and cost tracking
      raw_extract_json: {
        method: result.method,
        model: result.model ?? null,
        usage: result.usage ?? null,
        extracted: recipe,
        imported_at: new Date().toISOString(),
      },
      extraction_status: "needs_review",
      created_by_member_id: ctx.me.id,
    })
    .select("id")
    .single();
  if (error || !saved) return { error: "Couldn't save the imported recipe." };

  await replaceIngredients(supabase, ctx.family.id, saved.id, recipe.ingredients);
  redirect(`/recipes/${saved.id}/edit?imported=1`);
}
