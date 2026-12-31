// Reads schema.org Recipe data embedded in recipe pages as JSON-LD. Most recipe
// sites publish it, so this path needs no AI call and is exact.

import type { ImportedRecipe } from "./schema";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", frac12: "½", frac14: "¼", frac34: "¾",
  deg: "°", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

function clean(value: unknown): string {
  if (typeof value !== "string") return "";
  return decodeEntities(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

// "PT1H30M" -> 90; "PT45M" -> 45; also tolerates "P0DT0H20M"
export function isoDurationToMinutes(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const m = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+)S)?)?$/i);
  if (!m) return null;
  const minutes = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Math.round(Number(m[4] ?? 0) / 60);
  return minutes > 0 ? Math.round(minutes) : null;
}

// recipeYield: 4, "4", "4 servings", ["4", "4 servings"], "Makes 12 cookies"
export function parseYield(value: unknown): number | null {
  const values = Array.isArray(value) ? value : [value];
  for (const v of values) {
    if (typeof v === "number" && v > 0) return v;
    const match = typeof v === "string" ? v.match(/\d+(?:\.\d+)?/) : null;
    if (match && Number(match[0]) > 0) return Number(match[0]);
  }
  return null;
}

// recipeInstructions: a string, a list of strings, HowToStep objects, or
// HowToSection objects holding steps
export function parseInstructions(value: unknown): string[] {
  if (typeof value === "string") {
    return value
      .split(/\r?\n|(?<=\.)\s+(?=\d+[.)]\s)/)
      .map((s) => clean(s).replace(/^\d+[.)]\s*/, ""))
      .filter(Boolean);
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): string[] => {
    if (typeof item === "string") return [clean(item)].filter(Boolean);
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const obj = item as JsonObject;
      if (obj.itemListElement) return parseInstructions(obj.itemListElement);
      return [clean(obj.text ?? obj.name)].filter(Boolean);
    }
    return [];
  });
}

function imageUrl(value: unknown): string | null {
  if (typeof value === "string") return /^https?:\/\//.test(value) ? value : null;
  if (Array.isArray(value)) {
    for (const v of value) {
      const url = imageUrl(v);
      if (url) return url;
    }
    return null;
  }
  if (value && typeof value === "object") return imageUrl((value as JsonObject).url);
  return null;
}

function hasType(obj: JsonObject, type: string) {
  const t = obj["@type"];
  return t === type || (Array.isArray(t) && t.includes(type));
}

// Find the Recipe node anywhere in a JSON-LD document (arrays, @graph, nesting)
function findRecipe(node: Json): JsonObject | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const found = findRecipe(n);
      if (found) return found;
    }
    return null;
  }
  if (node && typeof node === "object") {
    if (hasType(node, "Recipe")) return node;
    for (const key of ["@graph", "mainEntity", "mainEntityOfPage"]) {
      if (node[key]) {
        const found = findRecipe(node[key]);
        if (found) return found;
      }
    }
  }
  return null;
}

const SLOT_WORDS: Record<ImportedRecipe["meal_slots"][number], RegExp> = {
  breakfast: /\b(breakfast|brunch|pancake|waffle|oatmeal|muffin)\b/i,
  lunch: /\b(lunch|sandwich|wrap|salad)\b/i,
  dinner: /\b(dinner|main|entree|entrée|supper)\b/i,
  snack: /\b(snack|appetizer|dessert|cookie)\b/i,
};

function guessSlots(text: string): ImportedRecipe["meal_slots"] {
  const slots = (Object.keys(SLOT_WORDS) as ImportedRecipe["meal_slots"]).filter((slot) => SLOT_WORDS[slot].test(text));
  return slots.length > 0 ? slots : ["dinner"];
}

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(clean).filter(Boolean);
  if (typeof value === "string") return value.split(",").map(clean).filter(Boolean);
  return [];
}

export function extractJsonLdRecipe(html: string): { recipe: ImportedRecipe; imageUrl: string | null } | null {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, raw] of blocks) {
    let data: Json;
    try {
      data = JSON.parse(raw.trim());
    } catch {
      continue;
    }
    const node = findRecipe(data);
    if (!node) continue;

    const ingredients = asList(node.recipeIngredient ?? node.ingredients);
    const steps = parseInstructions(node.recipeInstructions);
    const title = clean(node.name);
    if (!title || ingredients.length === 0) continue;

    const categories = [...asList(node.recipeCategory), ...asList(node.keywords)];
    const prep = isoDurationToMinutes(node.prepTime);
    const cook = isoDurationToMinutes(node.cookTime);
    const total = isoDurationToMinutes(node.totalTime);

    return {
      recipe: {
        is_recipe: true,
        title,
        description: clean(node.description) || null,
        servings: parseYield(node.recipeYield),
        prep_minutes: prep ?? (cook === null ? total : null),
        cook_minutes: cook,
        meal_slots: guessSlots(`${title} ${categories.join(" ")}`),
        tags: [],
        ingredients,
        steps,
      },
      imageUrl: imageUrl(node.image),
    };
  }
  return null;
}

// Readable text from a page, for the AI fallback: drops scripts, styles and
// chrome, keeps line breaks between blocks, caps the length.
export function htmlToText(html: string, maxChars = 60_000): string {
  const text = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(text)
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, maxChars);
}

export function pageSourceName(html: string, url: string): string {
  const siteName = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i)?.[1];
  return siteName ? decodeEntities(siteName).trim() : new URL(url).hostname.replace(/^www\./, "");
}
