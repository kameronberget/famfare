import { describe, expect, it } from "vitest";
import { matchCanonical, parseIngredientLine } from "./ingredients";

describe("parseIngredientLine", () => {
  it.each([
    ["1 lb ground beef", { quantity: 1, unit: "lb", unit_kind: "mass", quantity_base: 453.592, name: "ground beef" }],
    ["1½ lbs ground beef, browned", { quantity: 1.5, unit: "lb", name: "ground beef", preparation: "browned" }],
    ["1 1/2 cups milk", { quantity: 1.5, unit: "cup", unit_kind: "volume", quantity_base: 354.882 }],
    ["1/2 tsp salt", { quantity: 0.5, unit: "tsp", name: "salt" }],
    ["2 T butter", { quantity: 2, unit: "tbsp" }],
    ["2 t vanilla", { quantity: 2, unit: "tsp" }],
    ["8 fl oz apple juice", { unit: "fl oz", unit_kind: "volume", name: "apple juice" }],
    ["3 cloves garlic, minced", { quantity: 3, unit: "clove", unit_kind: "count", name: "garlic", preparation: "minced" }],
    ["2 eggs", { quantity: 2, unit: null, unit_kind: "count", quantity_base: 2, name: "eggs" }],
    ["2-3 tomatoes", { quantity: 2, name: "tomatoes" }],
    ["1 can (15 oz) black beans", { quantity: 1, unit: "can", name: "black beans" }],
    ["200g pasta", { quantity: 200, unit: "g", quantity_base: 200, name: "pasta" }],
    ["Salt and pepper to taste", { quantity: null, unit: null, unit_kind: null, name: "Salt and pepper to taste" }],
    ["cilantro (optional)", { name: "cilantro", is_optional: true }],
    ["- 1 cup of rice", { quantity: 1, unit: "cup", name: "rice" }],
    ["Tortillas", { quantity: null, unit: null, name: "Tortillas" }],
    // Real lines from an imported recipe page
    ["1 yellow onion (diced, $0.95)", { quantity: 1, name: "yellow onion", preparation: "diced" }],
    ["1 lb. chicken breast (boneless & skinless, $2.57**)", { unit: "lb", name: "chicken breast", preparation: "boneless & skinless" }],
    ["1 Tbsp olive oil ($0.18*)", { unit: "tbsp", name: "olive oil", preparation: null }],
    ["2 bell peppers, sliced (any color)", { name: "bell peppers", preparation: "sliced, any color" }],
  ])("parses %j", (line, expected) => {
    expect(parseIngredientLine(line)).toMatchObject(expected);
  });

  it("keeps the original line as raw_text", () => {
    expect(parseIngredientLine("  2  cups   flour ")?.raw_text).toBe("2 cups flour");
  });

  it("ignores blank lines", () => {
    expect(parseIngredientLine("   ")).toBeNull();
  });
});

describe("matchCanonical", () => {
  const dictionary = [
    { id: "beef", name: "ground beef", aliases: ["hamburger", "minced beef"] },
    { id: "cheddar", name: "cheddar cheese", aliases: ["shredded cheddar", "cheddar"] },
    { id: "tomato", name: "tomato", aliases: ["tomatoes"] },
    { id: "diced", name: "diced tomatoes", aliases: ["canned tomatoes"] },
    { id: "pepper", name: "black pepper", aliases: ["pepper"] },
    { id: "bell", name: "bell pepper", aliases: ["bell peppers", "red pepper"] },
    { id: "strawberry", name: "strawberry", aliases: [] },
    { id: "onion", name: "onion", aliases: ["onions", "yellow onion"] },
    { id: "milk", name: "milk", aliases: [] },
    { id: "salt", name: "salt", aliases: [] },
    { id: "garlic", name: "garlic", aliases: [] },
    { id: "garlic-powder", name: "garlic powder", aliases: [] },
    { id: "pasta", name: "pasta", aliases: ["penne", "ziti"] },
  ];

  it.each([
    ["ground beef", "beef"],
    ["lean hamburger", "beef"],
    ["shredded cheddar", "cheddar"],
    ["sharp cheddar", "cheddar"],
    ["tomatoes", "tomato"],
    ["diced tomatoes", "diced"],
    ["red bell peppers", "bell"],
    ["pepper", "pepper"],
    ["strawberries", "strawberry"],
    ["yellow onion", "onion"],
    ["sweet yellow onion", "onion"],
    ["garlic powder", "garlic-powder"],
    ["sea salt", "salt"],
    ["penne pasta", "pasta"],
  ])("matches %j", (name, id) => {
    expect(matchCanonical(name, dictionary)?.id).toBe(id);
  });

  it("returns null when nothing matches", () => {
    expect(matchCanonical("dragon fruit", dictionary)).toBeNull();
  });

  // Real lines from imported recipes that used to match the wrong ingredient
  it.each(["green onions", "onion powder", "cayenne pepper", "coconut milk", "garlic salt", "dried oregano"])(
    "doesn't mistake %j for a different ingredient",
    (name) => {
      expect(matchCanonical(name, dictionary)).toBeNull();
    },
  );
});
