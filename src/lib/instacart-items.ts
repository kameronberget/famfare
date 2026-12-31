// Maps shopping list items to Instacart Developer Platform line items.
// Units must be from Instacart's supported list, or quantity matching fails;
// names should read like search terms, without amounts.

export type InstacartLineItem = {
  name: string;
  display_text: string;
  line_item_measurements?: { quantity: number; unit: string }[];
};

// Our units -> Instacart's supported unit strings
const INSTACART_UNITS: Record<string, string> = {
  g: "gram",
  kg: "kilogram",
  oz: "ounce",
  lb: "pound",
  ml: "milliliter",
  l: "liter",
  tsp: "teaspoon",
  tbsp: "tablespoon",
  cup: "cup",
  pint: "pint",
  quart: "quart",
  gallon: "gallon",
  can: "can",
  bunch: "bunch",
  head: "head",
  package: "package",
  each: "each",
};

export function toInstacartLineItems(
  items: { display_name: string; quantity: number | null; unit: string | null; already_have: boolean }[],
): InstacartLineItem[] {
  return items
    .filter((item) => !item.already_have)
    .map((item) => {
      const name = item.display_name.trim();
      const lineItem: InstacartLineItem = {
        name,
        display_text: name.charAt(0).toUpperCase() + name.slice(1),
      };
      if (item.quantity !== null && item.quantity > 0) {
        const unit = item.unit === null ? "each" : INSTACART_UNITS[item.unit];
        // Unsupported units (clove, slice, …): let the shopper choose the amount
        if (unit) lineItem.line_item_measurements = [{ quantity: item.quantity, unit }];
      }
      return lineItem;
    });
}
