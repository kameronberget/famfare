import { describe, expect, it, vi } from "vitest";
import { extractRecipeWithClaude, IMPORT_MODEL, RecipeExtractionError } from "./claude";
import type { ImportedRecipe } from "./schema";

const recipe: ImportedRecipe = {
  is_recipe: true,
  title: "Grandma's Meatloaf",
  description: null,
  servings: 6,
  prep_minutes: 15,
  cook_minutes: 60,
  meal_slots: ["dinner"],
  tags: ["kid-favorite"],
  ingredients: ["2 lb ground beef", "1 cup breadcrumbs"],
  steps: ["Mix everything.", "Bake at 350°F for an hour."],
};

function fakeClient(response: Record<string, unknown>) {
  const parse = vi.fn().mockResolvedValue({
    model: IMPORT_MODEL,
    stop_reason: "end_turn",
    usage: { input_tokens: 1200, output_tokens: 300 },
    parsed_output: recipe,
    ...response,
  });
  return { client: { beta: { messages: { parse } } } as never, parse };
}

describe("extractRecipeWithClaude", () => {
  it("asks Claude for the recipe schema and returns it with usage", async () => {
    const { client, parse } = fakeClient({});
    const result = await extractRecipeWithClaude({ kind: "text", text: "Meatloaf…", sourceUrl: "https://example.com/r" }, client);

    expect(result).toEqual({ recipe, model: IMPORT_MODEL, usage: { input_tokens: 1200, output_tokens: 300 } });
    const params = parse.mock.calls[0][0];
    expect(params).toMatchObject({
      model: "claude-opus-5-5",
      fallbacks: "default",
      betas: ["server-side-fallback-2026-07-01"],
      output_config: { effort: "low" },
    });
    expect(params.output_config.format).toBeDefined();
    expect(params.messages[0].content[0].text).toContain("Source: https://example.com/r");
    expect(params.messages[0].content[0].text).toContain("<source>\nMeatloaf…\n</source>");
  });

  it("sends photos as images", async () => {
    const { client, parse } = fakeClient({});
    await extractRecipeWithClaude({ kind: "image", base64: "abc", mediaType: "image/jpeg" }, client);
    expect(parse.mock.calls[0][0].messages[0].content[0]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: "abc" },
    });
  });

  it("reports when there's no recipe", async () => {
    const { client } = fakeClient({ parsed_output: { ...recipe, is_recipe: false, ingredients: [] } });
    await expect(extractRecipeWithClaude({ kind: "text", text: "a blog post" }, client)).rejects.toThrow(
      new RecipeExtractionError("We couldn't find a recipe there."),
    );
  });

  it("handles a refusal before reading the output", async () => {
    const { client } = fakeClient({ stop_reason: "refusal", parsed_output: null });
    await expect(extractRecipeWithClaude({ kind: "text", text: "…" }, client)).rejects.toBeInstanceOf(RecipeExtractionError);
  });
});
