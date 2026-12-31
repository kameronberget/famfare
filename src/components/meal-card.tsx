import type { ReactNode } from "react";
import Link from "next/link";
import { DISH_COLORS, MealArt, dishFor } from "@/components/art";
import { parseIngredientLine } from "@/lib/ingredients";
import { totalMinutes, type MealSlot } from "@/lib/meals";
import { formatAmount } from "@/lib/shopping";

type MealSummary = {
  id: string;
  title: string;
  meal_slots: MealSlot[];
  prep_minutes: number | null;
  cook_minutes: number | null;
  photoUrl: string | null;
  extraction_status?: string;
};

export function mealMeta(recipe: { prep_minutes: number | null; cook_minutes: number | null; servings?: number | null }) {
  const minutes = totalMinutes(recipe);
  return [minutes && `${minutes} min`, recipe.servings && `Serves ${Number(recipe.servings)}`].filter(Boolean).join(" · ");
}

// A pastel meal card: color comes from the dish illustration
export function MealCard({
  recipe,
  href,
  desktopHref,
  selected = false,
  showReview = false,
  badge,
}: {
  recipe: MealSummary;
  href: string;
  // On desktop, open the side panel instead of a new page
  desktopHref?: string;
  selected?: boolean;
  showReview?: boolean;
  // e.g. the family's star rating
  badge?: ReactNode;
}) {
  // A compact row: small dish picture, then the name and details (denser on desktop)
  const body = (
    <>
      <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-white lg:size-12">
        <MealArt recipe={recipe} className="size-[88%]" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
        <span title={recipe.title} className="line-clamp-2 font-display text-lg leading-tight lg:line-clamp-1 lg:text-base">
          {recipe.title}
        </span>
        <span className="flex flex-wrap items-center gap-1 text-sm text-ink/70 lg:text-xs">
          {mealMeta(recipe) && <span>{mealMeta(recipe)}</span>}
          {badge}
          {showReview && recipe.extraction_status === "needs_review" && (
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs font-semibold">Check details</span>
          )}
        </span>
      </span>
    </>
  );
  const className = `flex h-full items-center gap-3 rounded-[1.5rem] p-3 transition hover:-translate-y-0.5 lg:gap-2.5 lg:rounded-2xl lg:p-2 lg:pr-3 ${
    DISH_COLORS[dishFor(recipe)]
  } ${selected ? "ring-[3px] ring-table" : ""}`;

  if (!desktopHref) {
    return (
      <Link href={href} className={className}>
        {body}
      </Link>
    );
  }
  return (
    <>
      <Link href={href} className={`${className} lg:hidden`}>
        {body}
      </Link>
      <Link href={desktopHref} scroll={false} className={`${className} hidden lg:flex`}>
        {body}
      </Link>
    </>
  );
}

// Ingredient rows: name on the left, amount on the right
export function IngredientRows({
  ingredients,
}: {
  ingredients: { id: string; raw_text: string; quantity: number | null; unit: string | null; is_optional: boolean }[];
}) {
  return (
    <ul className="divide-y divide-ink/10">
      {ingredients.map((ing) => {
        const parsed = parseIngredientLine(ing.raw_text);
        const name = parsed && parsed.quantity !== null ? parsed.name : ing.raw_text;
        const amount = formatAmount(ing.quantity, ing.unit);
        return (
          <li key={ing.id} className="flex items-baseline justify-between gap-4 py-3">
            <span className="first-letter:uppercase">
              {name}
              {ing.is_optional && <span className="text-muted"> (optional)</span>}
            </span>
            {amount && <span className="shrink-0 font-bold tabular-nums">{amount}</span>}
          </li>
        );
      })}
    </ul>
  );
}
