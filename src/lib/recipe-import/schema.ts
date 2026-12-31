import { z } from "zod";

// The one normalized shape every import path produces (schema.org JSON-LD or
// Claude). Ingredient lines stay as written; amounts, units and canonical
// matching happen in code (src/lib/ingredients.ts), like manual entry.
export const ImportedRecipeSchema = z.object({
  // False when the source has no recipe in it (Claude path only)
  is_recipe: z.boolean(),
  title: z.string(),
  description: z.string().nullable(),
  servings: z.number().nullable(),
  prep_minutes: z.number().int().nullable(),
  cook_minutes: z.number().int().nullable(),
  meal_slots: z.array(z.enum(["breakfast", "lunch", "dinner", "snack"])),
  tags: z.array(z.string()),
  ingredients: z.array(z.string()),
  steps: z.array(z.string()),
});

export type ImportedRecipe = z.infer<typeof ImportedRecipeSchema>;

export type ImportResult = {
  recipe: ImportedRecipe;
  method: "jsonld" | "ai";
  sourceName: string | null;
  imageUrl: string | null;
  model?: string;
  usage?: { input_tokens: number; output_tokens: number };
};
