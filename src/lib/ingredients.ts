// Parses free-text ingredient lines ("1½ lbs ground beef, browned") into the
// structured columns on recipe_ingredients, and matches them to the canonical
// ingredient dictionary so shopping lists can merge quantities.

export type UnitKind = "count" | "mass" | "volume";

export type ParsedIngredient = {
  raw_text: string;
  quantity: number | null;
  unit: string | null;
  unit_kind: UnitKind | null;
  // Grams for mass, millilitres for volume, the count itself for count units
  quantity_base: number | null;
  name: string;
  preparation: string | null;
  is_optional: boolean;
};

type UnitDef = { unit: string; kind: UnitKind; base: number };

const UNIT_DEFS: Record<string, UnitDef> = {};
function defineUnit(unit: string, kind: UnitKind, base: number, aliases: string[]) {
  for (const alias of [unit, ...aliases]) UNIT_DEFS[alias] = { unit, kind, base };
}

defineUnit("g", "mass", 1, ["gram", "grams", "gr"]);
defineUnit("kg", "mass", 1000, ["kilogram", "kilograms", "kilo", "kilos"]);
defineUnit("oz", "mass", 28.3495, ["ounce", "ounces"]);
defineUnit("lb", "mass", 453.592, ["lbs", "pound", "pounds"]);
defineUnit("ml", "volume", 1, ["milliliter", "milliliters", "millilitre", "millilitres"]);
defineUnit("l", "volume", 1000, ["liter", "liters", "litre", "litres"]);
defineUnit("tsp", "volume", 4.929, ["teaspoon", "teaspoons", "t"]);
defineUnit("tbsp", "volume", 14.787, ["tablespoon", "tablespoons", "tbs", "tbl", "T"]);
defineUnit("cup", "volume", 236.588, ["cups", "c"]);
defineUnit("fl oz", "volume", 29.574, ["fluid ounce", "fluid ounces", "fl. oz"]);
defineUnit("pint", "volume", 473.176, ["pints", "pt"]);
defineUnit("quart", "volume", 946.353, ["quarts", "qt"]);
defineUnit("gallon", "volume", 3785.41, ["gallons", "gal"]);
// Count-like units: summed as counts of that unit
for (const [unit, aliases] of [
  ["clove", ["cloves"]],
  ["can", ["cans"]],
  ["slice", ["slices"]],
  ["bunch", ["bunches"]],
  ["head", ["heads"]],
  ["package", ["packages", "pkg", "packet", "packets"]],
  ["jar", ["jars"]],
  ["stick", ["sticks"]],
  ["loaf", ["loaves"]],
  ["pinch", ["pinches"]],
  ["dash", ["dashes"]],
] as const) {
  defineUnit(unit, "count", 1, [...aliases]);
}

// Longest aliases first so "fl oz" wins over "oz" and "fluid ounces" over "ounces"
const UNIT_ALIASES = Object.keys(UNIT_DEFS).sort((a, b) => b.length - a.length);

const UNICODE_FRACTIONS: Record<string, number> = {
  "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75,
  "⅕": 0.2, "⅖": 0.4, "⅗": 0.6, "⅘": 0.8, "⅙": 1 / 6, "⅚": 5 / 6, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875,
};

const FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join("");
// "1", "1.5", "1/2", "1 1/2", "1½", "½", optionally a range "2-3" (takes the first number)
const QUANTITY_PATTERN = new RegExp(
  `^(\\d+(?:\\.\\d+)?\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?\\s*[${FRACTION_CHARS}]?|[${FRACTION_CHARS}])` +
    `(?:\\s*(?:-|–|to)\\s*(?:\\d+(?:\\.\\d+)?|[${FRACTION_CHARS}]))?`,
);

function parseQuantity(text: string): number | null {
  const trimmed = text.trim();
  const mixed = trimmed.match(/^(\d+(?:\.\d+)?)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = trimmed.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const withUnicode = trimmed.match(new RegExp(`^(\\d+(?:\\.\\d+)?)?\\s*([${FRACTION_CHARS}])$`));
  if (withUnicode) return Number(withUnicode[1] ?? 0) + UNICODE_FRACTIONS[withUnicode[2]];
  const plain = Number(trimmed);
  return Number.isFinite(plain) ? plain : null;
}

function round(value: number, places: number) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export function parseIngredientLine(line: string): ParsedIngredient | null {
  const raw = line.replace(/\s+/g, " ").trim();
  if (!raw) return null;

  let rest = raw.replace(/^[-•*]\s*/, "");
  let isOptional = false;
  if (/\(optional\)|,\s*optional$|^optional:?\s/i.test(rest)) {
    isOptional = true;
    rest = rest.replace(/\s*\(optional\)|,\s*optional$|^optional:?\s*/gi, "").trim();
  }

  let quantity: number | null = null;
  const quantityMatch = rest.match(QUANTITY_PATTERN);
  if (quantityMatch) {
    const first = quantityMatch[1];
    quantity = parseQuantity(first);
    rest = rest.slice(quantityMatch[0].length).trim();
  }

  let unitDef: UnitDef | null = null;
  // Units are case-insensitive, except "T" (tablespoon) vs "t" (teaspoon)
  for (const alias of UNIT_ALIASES) {
    const caseSensitive = alias === "T" || alias === "t";
    const candidate = rest.slice(0, alias.length);
    const matches = caseSensitive ? candidate === alias : candidate.toLowerCase() === alias.toLowerCase();
    const boundary = rest.charAt(alias.length);
    if (matches && (boundary === "" || /[\s.,)]/.test(boundary))) {
      // Bare single-letter units only count when a quantity came first ("2 c flour")
      if (alias.length === 1 && quantity === null) continue;
      unitDef = UNIT_DEFS[alias];
      rest = rest.slice(alias.length).replace(/^\.?\s*(of\s+)?/i, "");
      break;
    }
  }

  // Set aside parenthetical notes first ("(diced, $0.95)"), so commas inside
  // them don't split the name; they become part of the preparation
  const notes = [...rest.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].trim()).filter(Boolean);
  const withoutNotes = rest.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();

  let name = withoutNotes;
  let preparation: string | null = null;
  const comma = withoutNotes.indexOf(",");
  if (comma > 0) {
    name = withoutNotes.slice(0, comma).trim();
    preparation = withoutNotes.slice(comma + 1).trim() || null;
  }
  // Drop price notes like "$0.95" from the kept details
  const keptNotes = notes.map((n) => n.replace(/,?\s*\$[\d.]+\**/g, "").trim()).filter(Boolean);
  if (keptNotes.length > 0) preparation = [preparation, ...keptNotes].filter(Boolean).join(", ");

  const unitKind: UnitKind | null = unitDef?.kind ?? (quantity !== null ? "count" : null);
  const quantityBase =
    quantity === null ? null : round(quantity * (unitDef?.base ?? 1), 3);

  return {
    raw_text: raw,
    quantity: quantity === null ? null : round(quantity, 3),
    unit: unitDef?.unit ?? null,
    unit_kind: unitKind,
    quantity_base: quantityBase,
    name: name || raw,
    preparation,
    is_optional: isOptional,
  };
}

export type CanonicalIngredient = { id: string; name: string; aliases: string[] };

function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singular(word: string) {
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

// Words that turn an ingredient into a different one: "green onions" aren't
// onions, "cayenne pepper" isn't black pepper, "coconut milk" isn't milk.
const IDENTITY_MODIFIERS = new Set([
  "green", "spring", "cayenne", "sweet", "coconut", "almond", "oat", "soy", "rice", "white", "hot", "evaporated",
  "condensed", "powdered", "brown",
]);

// Picks the dictionary entry whose name or alias best matches the ingredient
// name: an exact match first, otherwise the longest phrase that ends the name
// ("yellow onion" -> onion). English puts the main noun last, so a phrase in the
// middle ("onion powder") doesn't count, and neither does one right after a
// word that changes what it is (an identity modifier, or another ingredient:
// "garlic salt").
export function matchCanonical(
  name: string,
  dictionary: CanonicalIngredient[],
): CanonicalIngredient | null {
  const target = normalizeName(name);
  if (!target) return null;
  const targetSingular = target.split(" ").map(singular).join(" ");

  // Single words that are themselves ingredients ("garlic", "onion", "chicken"),
  // mapped to their entry so a word can't block its own entry ("penne pasta")
  const ingredientWords = new Map<string, string>();
  for (const e of dictionary) {
    for (const p of [e.name, ...e.aliases]) {
      const word = singular(normalizeName(p));
      if (word && !word.includes(" ")) ingredientWords.set(word, e.id);
    }
  }

  let best: { entry: CanonicalIngredient; score: number } | null = null;
  for (const entry of dictionary) {
    for (const phrase of [entry.name, ...entry.aliases]) {
      const candidate = normalizeName(phrase);
      if (!candidate) continue;
      const candidateSingular = candidate.split(" ").map(singular).join(" ");

      let score = 0;
      if (candidate === target || candidateSingular === targetSingular) {
        score = 1000 + candidate.length;
      } else if (targetSingular.endsWith(` ${candidateSingular}`)) {
        const before = targetSingular.slice(0, -candidateSingular.length - 1).split(" ").at(-1) ?? "";
        const otherIngredient = ingredientWords.has(before) && ingredientWords.get(before) !== entry.id;
        if (!IDENTITY_MODIFIERS.has(before) && !otherIngredient) score = candidate.length;
      }
      if (score > 0 && (!best || score > best.score)) best = { entry, score };
    }
  }
  return best?.entry ?? null;
}
