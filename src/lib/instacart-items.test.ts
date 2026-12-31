import { describe, expect, it } from "vitest";
import { toInstacartLineItems } from "./instacart-items";

describe("toInstacartLineItems", () => {
  it("maps units to Instacart's supported strings and skips items the family has", () => {
    expect(
      toInstacartLineItems([
        { display_name: "ground beef", quantity: 1.5, unit: "lb", already_have: false },
        { display_name: "tortilla", quantity: 16, unit: null, already_have: false },
        { display_name: "garlic", quantity: 3, unit: "clove", already_have: false },
        { display_name: "salt", quantity: null, unit: null, already_have: false },
        { display_name: "olive oil", quantity: 2, unit: "tbsp", already_have: true },
      ]),
    ).toEqual([
      { name: "ground beef", display_text: "Ground beef", line_item_measurements: [{ quantity: 1.5, unit: "pound" }] },
      { name: "tortilla", display_text: "Tortilla", line_item_measurements: [{ quantity: 16, unit: "each" }] },
      { name: "garlic", display_text: "Garlic" },
      { name: "salt", display_text: "Salt" },
    ]);
  });
});
