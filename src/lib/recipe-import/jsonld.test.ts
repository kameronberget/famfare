import { describe, expect, it } from "vitest";
import { extractJsonLdRecipe, htmlToText, isoDurationToMinutes, pageSourceName, parseInstructions, parseYield } from "./jsonld";

const page = (jsonld: unknown) =>
  `<html><head><meta property="og:site_name" content="Cozy Kitchen &amp; Co"><script type="application/ld+json">${JSON.stringify(jsonld)}</script></head><body>…</body></html>`;

describe("extractJsonLdRecipe", () => {
  it("reads a Recipe nested in @graph", () => {
    const result = extractJsonLdRecipe(
      page({
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebPage", name: "Page" },
          {
            "@type": ["Recipe"],
            name: "Sheet-Pan Chicken Fajitas",
            description: "Weeknight fajitas &amp; peppers",
            recipeYield: ["4", "4 servings"],
            prepTime: "PT15M",
            cookTime: "PT25M",
            recipeCategory: "Dinner",
            image: [{ "@type": "ImageObject", url: "https://example.com/fajitas.jpg" }],
            recipeIngredient: ["1 ½ lbs chicken breast", "2 bell peppers, sliced"],
            recipeInstructions: [
              { "@type": "HowToSection", name: "Prep", itemListElement: [{ "@type": "HowToStep", text: "Slice the peppers." }] },
              { "@type": "HowToStep", text: "Roast at 425&deg;F for 25 minutes." },
            ],
          },
        ],
      }),
    );

    expect(result?.recipe).toEqual({
      is_recipe: true,
      title: "Sheet-Pan Chicken Fajitas",
      description: "Weeknight fajitas & peppers",
      servings: 4,
      prep_minutes: 15,
      cook_minutes: 25,
      meal_slots: ["dinner"],
      tags: [],
      ingredients: ["1 ½ lbs chicken breast", "2 bell peppers, sliced"],
      steps: ["Slice the peppers.", "Roast at 425°F for 25 minutes."],
    });
    expect(result?.imageUrl).toBe("https://example.com/fajitas.jpg");
  });

  it("guesses meal slots from the title and category", () => {
    const result = extractJsonLdRecipe(
      page({ "@type": "Recipe", name: "Blueberry Pancakes", recipeCategory: "Breakfast", recipeIngredient: ["2 cups flour"] }),
    );
    expect(result?.recipe.meal_slots).toEqual(["breakfast"]);
  });

  it("uses total time when only that is given", () => {
    const result = extractJsonLdRecipe(page({ "@type": "Recipe", name: "Chili", totalTime: "PT1H10M", recipeIngredient: ["1 lb beef"] }));
    expect(result?.recipe).toMatchObject({ prep_minutes: 70, cook_minutes: null });
  });

  it("returns null without a usable Recipe", () => {
    expect(extractJsonLdRecipe(page({ "@type": "Article", name: "Not a recipe" }))).toBeNull();
    expect(extractJsonLdRecipe(page({ "@type": "Recipe", name: "No ingredients" }))).toBeNull();
    expect(extractJsonLdRecipe("<script type='application/ld+json'>{broken</script>")).toBeNull();
    expect(extractJsonLdRecipe("<p>plain page</p>")).toBeNull();
  });
});

describe("helpers", () => {
  it("parses ISO 8601 durations", () => {
    expect(isoDurationToMinutes("PT1H30M")).toBe(90);
    expect(isoDurationToMinutes("P0DT0H20M")).toBe(20);
    expect(isoDurationToMinutes("PT0S")).toBeNull();
    expect(isoDurationToMinutes("20 minutes")).toBeNull();
  });

  it("parses yields", () => {
    expect(parseYield("Makes 12 cookies")).toBe(12);
    expect(parseYield(6)).toBe(6);
    expect(parseYield(["", "8 servings"])).toBe(8);
    expect(parseYield(undefined)).toBeNull();
  });

  it("splits a single instructions string into steps", () => {
    expect(parseInstructions("1. Mix. 2. Bake.\n3. Cool")).toEqual(["Mix.", "Bake.", "Cool"]);
  });

  it("turns HTML into readable text without scripts or chrome", () => {
    const text = htmlToText("<nav>Menu</nav><h1>Soup</h1><script>x()</script><ul><li>2 carrots</li><li>1 onion</li></ul><p>Simmer &amp; serve.</p>");
    expect(text).toBe("Soup\n- 2 carrots\n- 1 onion\nSimmer & serve.");
  });

  it("names the source", () => {
    expect(pageSourceName(page({}), "https://cozy.example/r/1")).toBe("Cozy Kitchen & Co");
    expect(pageSourceName("<p></p>", "https://www.example.com/r/1")).toBe("example.com");
  });
});
