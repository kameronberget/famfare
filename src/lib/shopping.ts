// Builds a shopping list from a week's plan: scales each recipe to the planned
// servings, merges the same ingredient across meals (only when units are
// compatible), converts to friendly US units, and applies pantry memory.

import type { UnitKind } from "./ingredients";

export type PlannedRecipe = {
  recipe_id: string;
  // Servings the recipe was written for, and the servings planned (null = as written)
  recipe_servings: number | null;
  planned_servings: number | null;
  ingredients: {
    canonical_ingredient_id: string | null;
    raw_text: string;
    quantity: number | null;
    unit: string | null;
    unit_kind: UnitKind | null;
    quantity_base: number | null;
    is_optional: boolean;
  }[];
};

export type Canonical = {
  id: string;
  name: string;
  category: string | null;
  default_unit: string | null;
  default_unit_kind: UnitKind | null;
};

export type PantryItem = {
  kind: "staple" | "always_have";
  canonical_ingredient_id: string | null;
  display_name: string;
  category: string | null;
  quantity: number | null;
  unit: string | null;
};

export type ListLine = {
  canonical_ingredient_id: string | null;
  display_name: string;
  quantity: number | null;
  unit: string | null;
  category: string;
  already_have: boolean;
  source_recipe_ids: string[];
  notes: string | null;
};

const MASS_UNITS: Record<string, number> = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };
const VOLUME_UNITS: Record<string, number> = {
  ml: 1, l: 1000, tsp: 4.929, tbsp: 14.787, "fl oz": 29.574, cup: 236.588, pint: 473.176, quart: 946.353, gallon: 3785.41,
};

// Round to a shopping-friendly amount: quarters for small amounts, whole numbers above 10
function friendly(n: number): number {
  // Tolerance absorbs floating-point noise from unit round trips (24 oz -> g -> oz)
  if (n >= 10) return Math.ceil(n - 1e-6);
  return Math.ceil(n * 4 - 1e-6) / 4;
}

// Base amount (grams, ml, or a count) of a quantity in a unit, if comparable
function toBase(quantity: number, unit: string | null): { kind: UnitKind; base: number } | null {
  if (unit === null) return { kind: "count", base: quantity };
  if (MASS_UNITS[unit]) return { kind: "mass", base: quantity * MASS_UNITS[unit] };
  if (VOLUME_UNITS[unit]) return { kind: "volume", base: quantity * VOLUME_UNITS[unit] };
  return null;
}

// Convert a base amount (grams or ml) to the unit people shop in
export function toShoppingUnit(
  kind: "mass" | "volume",
  base: number,
  preferred: string | null,
): { quantity: number; unit: string } {
  const table = kind === "mass" ? MASS_UNITS : VOLUME_UNITS;
  if (preferred && table[preferred]) {
    return { quantity: friendly(base / table[preferred]), unit: preferred };
  }
  if (kind === "mass") {
    return base >= MASS_UNITS.lb * 0.75
      ? { quantity: friendly(base / MASS_UNITS.lb), unit: "lb" }
      : { quantity: friendly(base / MASS_UNITS.oz), unit: "oz" };
  }
  if (base >= VOLUME_UNITS.cup / 4) return { quantity: friendly(base / VOLUME_UNITS.cup), unit: "cup" };
  if (base >= VOLUME_UNITS.tbsp) return { quantity: friendly(base / VOLUME_UNITS.tbsp), unit: "tbsp" };
  return { quantity: friendly(base / VOLUME_UNITS.tsp), unit: "tsp" };
}

function cleanName(raw: string) {
  return raw
    .replace(/^[\d\s.,/½⅓⅔¼¾⅛-]+/, "")
    .replace(/\(.*?\)/g, "")
    .split(",")[0]
    .trim();
}

type Bucket = {
  canonical: Canonical | null;
  name: string;
  kind: UnitKind | null;
  countUnit: string | null;
  base: number;
  hasAmount: boolean;
  optionalOnly: boolean;
  recipes: Set<string>;
};

export function buildShoppingList(
  plan: PlannedRecipe[],
  canonicals: Canonical[],
  pantry: PantryItem[],
): ListLine[] {
  const byId = new Map(canonicals.map((c) => [c.id, c]));
  const buckets = new Map<string, Bucket>();

  for (const recipe of plan) {
    const scale =
      recipe.planned_servings && recipe.recipe_servings ? recipe.planned_servings / recipe.recipe_servings : 1;

    for (const ing of recipe.ingredients) {
      const canonical = ing.canonical_ingredient_id ? (byId.get(ing.canonical_ingredient_id) ?? null) : null;
      const name = canonical?.name ?? cleanName(ing.raw_text).toLowerCase();
      if (!name) continue;

      // Mass and volume merge on base units; counts merge per count unit ("can" vs "each")
      const kind = ing.quantity_base !== null ? ing.unit_kind : null;
      const countUnit = kind === "count" ? (ing.unit ?? null) : null;
      const key = `${canonical?.id ?? name}|${kind ?? "none"}|${countUnit ?? ""}`;

      const bucket =
        buckets.get(key) ??
        ({
          canonical,
          name,
          kind,
          countUnit,
          base: 0,
          hasAmount: false,
          optionalOnly: true,
          recipes: new Set<string>(),
        } satisfies Bucket);

      if (ing.quantity_base !== null) {
        bucket.base += ing.quantity_base * scale;
        bucket.hasAmount = true;
      }
      bucket.optionalOnly &&= ing.is_optional;
      bucket.recipes.add(recipe.recipe_id);
      buckets.set(key, bucket);
    }
  }

  const alwaysHave = pantry.filter((p) => p.kind === "always_have");
  const haveIt = (canonicalId: string | null, name: string) =>
    alwaysHave.some(
      (p) =>
        (canonicalId && p.canonical_ingredient_id === canonicalId) ||
        p.display_name.toLowerCase() === name.toLowerCase(),
    );

  const lines: ListLine[] = [...buckets.values()].map((b) => {
    let quantity: number | null = null;
    let unit: string | null = null;
    if (b.hasAmount && (b.kind === "mass" || b.kind === "volume")) {
      const preferred = b.canonical?.default_unit_kind === b.kind ? b.canonical.default_unit : null;
      ({ quantity, unit } = toShoppingUnit(b.kind, b.base, preferred));
    } else if (b.hasAmount && b.kind === "count") {
      quantity = Math.ceil(b.base - 1e-9);
      unit = b.countUnit;
    }

    return {
      canonical_ingredient_id: b.canonical?.id ?? null,
      display_name: b.name,
      quantity,
      unit,
      category: b.canonical?.category ?? "Other",
      already_have: haveIt(b.canonical?.id ?? null, b.name),
      source_recipe_ids: [...b.recipes],
      notes: b.optionalOnly ? "Optional" : null,
    };
  });

  // Staples ride along on every list. When a recipe already needs one, keep a
  // single line with the larger amount (a gallon of milk beats 3 cups).
  for (const staple of pantry.filter((p) => p.kind === "staple")) {
    const covered = lines.find(
      (l) =>
        (staple.canonical_ingredient_id && l.canonical_ingredient_id === staple.canonical_ingredient_id) ||
        l.display_name.toLowerCase() === staple.display_name.toLowerCase(),
    );
    if (covered) {
      const want = staple.quantity !== null ? toBase(staple.quantity, staple.unit) : null;
      const have = covered.quantity !== null ? toBase(covered.quantity, covered.unit) : null;
      if (want && (!have || (have.kind === want.kind && want.base > have.base))) {
        covered.quantity = staple.quantity;
        covered.unit = staple.unit;
      }
      covered.notes = covered.notes ?? "Staple";
      continue;
    }
    lines.push({
      canonical_ingredient_id: staple.canonical_ingredient_id,
      display_name: staple.display_name,
      quantity: staple.quantity,
      unit: staple.unit,
      category: staple.category ?? byId.get(staple.canonical_ingredient_id ?? "")?.category ?? "Other",
      already_have: false,
      source_recipe_ids: [],
      notes: "Staple",
    });
  }

  return lines.sort((a, b) => a.category.localeCompare(b.category) || a.display_name.localeCompare(b.display_name));
}

// "2 egg" -> "2 eggs": pluralize count items with no unit
export function displayName(name: string, quantity: number | null, unit: string | null): string {
  if (unit !== null || quantity === null || quantity <= 1) return name;
  if (/(s|sh|ch|x)$/.test(name)) return `${name}es`;
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
  if (/(potato|tomato)$/.test(name)) return `${name}es`;
  return `${name}s`;
}

export function formatAmount(quantity: number | null, unit: string | null): string {
  if (quantity === null) return "";
  const whole = Math.floor(quantity);
  const frac = quantity - whole;
  const fracText = frac === 0.25 ? "¼" : frac === 0.5 ? "½" : frac === 0.75 ? "¾" : frac > 0 ? `.${String(frac.toFixed(2)).slice(2)}` : "";
  const number = whole === 0 && fracText && !fracText.startsWith(".") ? fracText : `${whole}${fracText}`;
  if (!unit) return number;
  const plural = quantity > 1 && ["cup", "can", "clove", "slice", "head", "bunch", "package", "jar", "stick", "pint", "quart", "gallon"].includes(unit);
  return `${number} ${unit}${plural ? "s" : ""}`;
}
