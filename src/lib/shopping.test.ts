import { describe, expect, it } from "vitest";
import { buildShoppingList, displayName, formatAmount, toShoppingUnit, type Canonical, type PlannedRecipe } from "./shopping";

const canonicals: Canonical[] = [
  { id: "beef", name: "ground beef", category: "Meat & Seafood", default_unit: "lb", default_unit_kind: "mass" },
  { id: "milk", name: "milk", category: "Dairy & Eggs", default_unit: "cup", default_unit_kind: "volume" },
  { id: "tortilla", name: "tortilla", category: "Bakery", default_unit: "each", default_unit_kind: "count" },
  { id: "beans", name: "black beans", category: "Canned & Jarred", default_unit: "can", default_unit_kind: "count" },
  { id: "salt", name: "salt", category: "Spices", default_unit: "tsp", default_unit_kind: "volume" },
  { id: "egg", name: "egg", category: "Dairy & Eggs", default_unit: "each", default_unit_kind: "count" },
];

const ing = (over: Partial<PlannedRecipe["ingredients"][number]>): PlannedRecipe["ingredients"][number] => ({
  canonical_ingredient_id: null,
  raw_text: "",
  quantity: null,
  unit: null,
  unit_kind: null,
  quantity_base: null,
  is_optional: false,
  ...over,
});

const tacos: PlannedRecipe = {
  recipe_id: "tacos",
  recipe_servings: 4,
  planned_servings: null,
  ingredients: [
    ing({ canonical_ingredient_id: "beef", raw_text: "1 lb ground beef", quantity: 1, unit: "lb", unit_kind: "mass", quantity_base: 453.592 }),
    ing({ canonical_ingredient_id: "tortilla", raw_text: "8 tortillas", quantity: 8, unit_kind: "count", quantity_base: 8 }),
    ing({ canonical_ingredient_id: "salt", raw_text: "Salt to taste" }),
  ],
};

const chili: PlannedRecipe = {
  recipe_id: "chili",
  recipe_servings: 6,
  planned_servings: null,
  ingredients: [
    ing({ canonical_ingredient_id: "beef", raw_text: "8 oz ground beef", quantity: 8, unit: "oz", unit_kind: "mass", quantity_base: 226.796 }),
    ing({ canonical_ingredient_id: "beans", raw_text: "1 can black beans", quantity: 1, unit: "can", unit_kind: "count", quantity_base: 1 }),
    ing({ raw_text: "1 dragon fruit, sliced", quantity: 1, unit_kind: "count", quantity_base: 1, is_optional: true }),
  ],
};

describe("buildShoppingList", () => {
  it("merges the same ingredient across meals in compatible units", () => {
    const lines = buildShoppingList([tacos, chili], canonicals, []);
    const beef = lines.find((l) => l.canonical_ingredient_id === "beef");
    expect(beef).toMatchObject({ quantity: 1.5, unit: "lb", category: "Meat & Seafood" });
    expect(beef?.source_recipe_ids.sort()).toEqual(["chili", "tacos"]);
  });

  it("scales a recipe to the planned servings", () => {
    const doubled = { ...tacos, planned_servings: 8 };
    const lines = buildShoppingList([doubled], canonicals, []);
    expect(lines.find((l) => l.canonical_ingredient_id === "tortilla")?.quantity).toBe(16);
    expect(lines.find((l) => l.canonical_ingredient_id === "beef")?.quantity).toBe(2);
  });

  it("counts a recipe twice when it's planned twice", () => {
    const lines = buildShoppingList([tacos, tacos], canonicals, []);
    expect(lines.find((l) => l.canonical_ingredient_id === "tortilla")?.quantity).toBe(16);
  });

  it("keeps amount-less and unmatched items, and notes optional ones", () => {
    const lines = buildShoppingList([tacos, chili], canonicals, []);
    expect(lines.find((l) => l.display_name === "salt")).toMatchObject({ quantity: null, unit: null });
    expect(lines.find((l) => l.display_name === "dragon fruit")).toMatchObject({
      canonical_ingredient_id: null,
      category: "Other",
      notes: "Optional",
    });
  });

  it("applies pantry memory: always-have items are pre-marked, staples are added once", () => {
    const lines = buildShoppingList([tacos], canonicals, [
      { kind: "always_have", canonical_ingredient_id: "salt", display_name: "salt", category: null, quantity: null, unit: null },
      { kind: "staple", canonical_ingredient_id: "milk", display_name: "milk", category: null, quantity: 1, unit: "gallon" },
      { kind: "staple", canonical_ingredient_id: "tortilla", display_name: "tortilla", category: null, quantity: 1, unit: null },
    ]);
    expect(lines.find((l) => l.display_name === "salt")?.already_have).toBe(true);
    expect(lines.find((l) => l.display_name === "milk")).toMatchObject({
      quantity: 1,
      unit: "gallon",
      category: "Dairy & Eggs",
      notes: "Staple",
    });
    expect(lines.filter((l) => l.canonical_ingredient_id === "tortilla")).toHaveLength(1);
  });

  it("keeps the larger amount when a recipe also needs a staple", () => {
    const pancakes: PlannedRecipe = {
      recipe_id: "pancakes",
      recipe_servings: 4,
      planned_servings: null,
      ingredients: [
        ing({ canonical_ingredient_id: "milk", raw_text: "3 cups milk", quantity: 3, unit: "cup", unit_kind: "volume", quantity_base: 709.764 }),
        ing({ canonical_ingredient_id: "egg", raw_text: "2 eggs", quantity: 2, unit_kind: "count", quantity_base: 2 }),
      ],
    };
    const lines = buildShoppingList([pancakes], canonicals, [
      { kind: "staple", canonical_ingredient_id: "milk", display_name: "milk", category: null, quantity: 1, unit: "gallon" },
      { kind: "staple", canonical_ingredient_id: "egg", display_name: "egg", category: null, quantity: 1, unit: null },
    ]);
    expect(lines.find((l) => l.display_name === "milk")).toMatchObject({ quantity: 1, unit: "gallon", notes: "Staple" });
    // The recipe needs more eggs than the staple amount, so the recipe amount stays
    expect(lines.find((l) => l.display_name === "egg")).toMatchObject({ quantity: 2, unit: null });
  });

  it("sorts by aisle, then name", () => {
    const lines = buildShoppingList([tacos, chili], canonicals, []);
    const categories = lines.map((l) => l.category);
    expect(categories).toEqual([...categories].sort());
  });
});

describe("units", () => {
  it("converts to shopping units", () => {
    expect(toShoppingUnit("mass", 226.796, null)).toEqual({ quantity: 8, unit: "oz" });
    expect(toShoppingUnit("mass", 680.388, null)).toEqual({ quantity: 1.5, unit: "lb" });
    expect(toShoppingUnit("volume", 29.574, null)).toEqual({ quantity: 2, unit: "tbsp" });
    expect(toShoppingUnit("volume", 591.47, "cup")).toEqual({ quantity: 2.5, unit: "cup" });
    // No rounding up from floating-point noise
    expect(toShoppingUnit("mass", 24 * 28.3495, "oz")).toEqual({ quantity: 24, unit: "oz" });
  });

  it("formats amounts", () => {
    expect(formatAmount(1.5, "lb")).toBe("1½ lb");
    expect(formatAmount(0.25, "cup")).toBe("¼ cup");
    expect(formatAmount(2, "can")).toBe("2 cans");
    expect(formatAmount(8, null)).toBe("8");
    expect(formatAmount(null, null)).toBe("");
    expect(displayName("egg", 12, null)).toBe("eggs");
    expect(displayName("strawberry", 3, null)).toBe("strawberries");
    expect(displayName("potato", 4, null)).toBe("potatoes");
    expect(displayName("ground beef", 2, "lb")).toBe("ground beef");
    expect(displayName("apple", 1, null)).toBe("apple");
  });
});
