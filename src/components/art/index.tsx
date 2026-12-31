import type { CSSProperties } from "react";
import { avatarFor } from "@/lib/avatars";
import type { MealSlot } from "@/lib/meals";
import { AVATAR_ART, DISH_ART, ICON_ART } from "./art-data";

type ArtEntry = { viewBox: string; body: string };

function Art({
  art,
  className,
  style,
  label,
  stroke = false,
}: {
  art: ArtEntry;
  className?: string;
  style?: CSSProperties;
  label?: string;
  // Line icons are drawn with strokes, not fills
  stroke?: boolean;
}) {
  return (
    <svg
      viewBox={art.viewBox}
      className={className}
      style={style}
      {...(stroke && {
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2.2,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
      })}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      // Static, trusted artwork from the design mockup (art-data.ts)
      dangerouslySetInnerHTML={{ __html: art.body }}
    />
  );
}

export type IconName = keyof typeof ICON_ART;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return <Art art={ICON_ART[name]} className={className} stroke />;
}

export function Avatar({
  member,
  className = "size-10",
  label = true,
}: {
  member: { id: string; avatar_url: string | null; display_name?: string };
  className?: string;
  label?: boolean;
}) {
  return (
    <Art
      art={AVATAR_ART[avatarFor(member)]}
      className={`shrink-0 rounded-full ${className}`}
      label={label ? member.display_name : undefined}
    />
  );
}

export type DishKind = keyof typeof DISH_ART;

// Card color for each dish illustration, matching the mockup
export const DISH_COLORS: Record<DishKind, string> = {
  tacos: "bg-pink",
  pancakes: "bg-lavender",
  spaghetti: "bg-pistachio",
  bowl: "bg-butter",
  pizza: "bg-sky",
  "grilled-cheese": "bg-pink",
  ramen: "bg-butter",
  yogurt: "bg-sky",
};

const DISH_WORDS: [DishKind, RegExp][] = [
  ["tacos", /\b(taco|burrito|fajita|quesadilla|enchilada|nacho)/i],
  ["pizza", /\b(pizza|flatbread|calzone)/i],
  ["spaghetti", /\b(spaghetti|pasta|ziti|penne|lasagna|meatball|mac\b|macaroni|noodle bake|alfredo)/i],
  ["ramen", /\b(ramen|noodle|soup|pho|chili|stew|curry)/i],
  ["grilled-cheese", /\b(grilled cheese|sandwich|wrap|pb&j|panini|burger|sub\b|toast\b|melt)/i],
  ["pancakes", /\b(pancake|waffle|french toast|crepe)/i],
  ["yogurt", /\b(yogurt|oat|granola|smoothie|parfait|fruit|berry|berries|cereal)/i],
  ["bowl", /\b(bowl|salmon|rice|stir[- ]?fry|chicken|fish|salad)/i],
];

const SLOT_DISH: Record<MealSlot, DishKind> = {
  breakfast: "pancakes",
  lunch: "grilled-cheese",
  dinner: "bowl",
  snack: "yogurt",
};

// The illustration that best fits a recipe, from its name, then its meal
export function dishFor(recipe: { title: string; meal_slots?: readonly string[] }): DishKind {
  for (const [kind, words] of DISH_WORDS) if (words.test(recipe.title)) return kind;
  const slot = recipe.meal_slots?.[0] as MealSlot | undefined;
  return slot ? SLOT_DISH[slot] : "bowl";
}

export function Dish({ kind, className = "size-24" }: { kind: DishKind; className?: string }) {
  return <Art art={DISH_ART[kind]} className={`shrink-0 ${className}`} />;
}

// A recipe's own photo in a plate-shaped circle, or its illustration
export function MealArt({
  recipe,
  className = "size-24",
}: {
  recipe: { title: string; meal_slots?: readonly string[]; photoUrl?: string | null };
  className?: string;
}) {
  if (recipe.photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
      <img src={recipe.photoUrl} alt="" className={`shrink-0 rounded-full border-4 border-white object-cover ${className}`} />
    );
  }
  return <Dish kind={dishFor(recipe)} className={className} />;
}

export function Logo({ variant = "primary", className = "h-9 w-auto" }: { variant?: "primary" | "reverse"; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static brand SVG
    <img src={`/brand/horizontal-${variant}.svg`} alt="Famfare" className={className} />
  );
}

export function BrandMark({ className = "size-9" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- static brand SVG
  return <img src="/brand/table-primary.svg" alt="Famfare" className={className} />;
}
