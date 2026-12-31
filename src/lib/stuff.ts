// "Our Stuff" helpers: barcodes, restock timing, and which illustration fits.

// Digits of a valid UPC-A, EAN-13, EAN-8 or GTIN-14, or null. The last digit is
// a mod-10 check digit, which catches most misreads.
export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (![8, 12, 13, 14].includes(digits.length)) return null;
  const body = digits.slice(0, -1);
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    // Weights alternate 3,1,3,1... counting from the digit next to the check digit
    const weight = (body.length - i) % 2 === 1 ? 3 : 1;
    sum += Number(body[i]) * weight;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(digits.at(-1)) ? digits : null;
}

export const CADENCES = [
  { days: 7, label: "Every week" },
  { days: 14, label: "Every 2 weeks" },
  { days: 30, label: "Every month" },
  { days: 60, label: "Every 2 months" },
  { days: 90, label: "Every 3 months" },
  { days: 180, label: "Every 6 months" },
  { days: 365, label: "Every year" },
] as const;

export function cadenceLabel(days: number | null): string {
  if (!days) return "When we run out";
  return CADENCES.find((c) => c.days === days)?.label ?? `Every ${days} days`;
}

const DAY = 24 * 60 * 60 * 1000;

export type RestockState =
  | { kind: "needed" } // someone said "we're out"
  | { kind: "due"; dueAt: Date } // due within a week, or overdue
  | { kind: "later"; dueAt: Date }
  | { kind: "none" }; // no cadence, or never bought

// Items due within this window are added to the next shopping list
export const DUE_WINDOW_DAYS = 7;

export function restockState(
  item: { needed_at: string | null; last_purchased_at: string | null; reorder_cadence_days: number | null },
  now = new Date(),
): RestockState {
  if (item.needed_at) return { kind: "needed" };
  if (!item.reorder_cadence_days || !item.last_purchased_at) return { kind: "none" };
  const dueAt = new Date(new Date(item.last_purchased_at).getTime() + item.reorder_cadence_days * DAY);
  return dueAt.getTime() - now.getTime() <= DUE_WINDOW_DAYS * DAY ? { kind: "due", dueAt } : { kind: "later", dueAt };
}

export function restockLabel(state: RestockState, now = new Date()): string | null {
  switch (state.kind) {
    case "needed":
      return "We're out";
    case "due":
      return state.dueAt.getTime() < now.getTime() ? "Overdue" : "Due this week";
    case "later": {
      const weeks = Math.round((state.dueAt.getTime() - now.getTime()) / (7 * DAY));
      return weeks <= 1 ? "Due next week" : weeks < 9 ? `Due in ${weeks} weeks` : `Due in ${Math.round(weeks / 4.3)} months`;
    }
    default:
      return null;
  }
}

export type ProductKind = "bottle" | "jug" | "filter" | "tube" | "box" | "can";

const PRODUCT_WORDS: [ProductKind, RegExp][] = [
  ["filter", /\b(filter|furnace|hvac|air purifier)/i],
  ["jug", /\b(oil|motor|antifreeze|coolant|detergent|bleach|jug|gallon|washer fluid)/i],
  ["tube", /\b(gel|toothpaste|tube|cream|ointment|lotion|sunscreen|pomade)/i],
  ["can", /\b(can|spray|aerosol|deodorant|dog food|cat food|coffee)/i],
  ["bottle", /\b(shampoo|conditioner|soap|wash|bottle|vitamin|syrup|sauce|cleaner)/i],
];

export function productKind(item: { name: string; category?: string | null }): ProductKind {
  const text = `${item.name} ${item.category ?? ""}`;
  for (const [kind, words] of PRODUCT_WORDS) if (words.test(text)) return kind;
  return "box";
}

// Card colors from the mockup, by illustration
export const PRODUCT_COLORS: Record<ProductKind, string> = {
  bottle: "bg-sky",
  jug: "bg-butter",
  filter: "bg-pistachio",
  tube: "bg-lavender",
  box: "bg-blush",
  can: "bg-sky",
};
