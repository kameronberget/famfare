import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Dish, Icon, MealArt } from "@/components/art";
import { IngredientRows, MealCard, mealMeta } from "@/components/meal-card";
import { ScoreBadge } from "@/components/meal-score";
import { buttonClass, Card, chipClass } from "@/components/ui";
import { INPUT_CLASS } from "@/components/form";
import { requireFamily } from "@/lib/dal";
import { getRecipeScores } from "@/lib/data/meal-scores";
import { getRecipe, listRecipes } from "@/lib/data/recipes";
import { MEAL_SLOTS, SLOT_LABELS, isMealSlot, totalMinutes } from "@/lib/meals";

export const metadata: Metadata = { title: "Our meals · Famfare" };

export default function RecipesPage({ searchParams }: PageProps<"/recipes">) {
  return (
    <AppPage fallback="Loading your meals…">
      <Recipes searchParams={searchParams} />
    </AppPage>
  );
}

const TAG_FILTERS = [
  { key: "favorites", label: "Family favorites" },
  { key: "quick", label: "Quick" },
  { key: "kid-favorite", label: "Kid favorite" },
];

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Recipes({ searchParams }: Pick<PageProps<"/recipes">, "searchParams">) {
  const ctx = await requireFamily();
  const params = await searchParams;
  const filter = one(params.filter);
  const query = one(params.q).trim().toLowerCase();
  const isParent = ctx.active.role === "parent";

  const [all, scores] = await Promise.all([listRecipes(ctx.family.id), getRecipeScores(ctx.family, ctx.members)]);
  const filtered = all.filter((r) => {
    if (query && !r.title.toLowerCase().includes(query) && !r.tags.some((t) => t.includes(query))) return false;
    if (isMealSlot(filter)) return r.meal_slots.includes(filter);
    if (filter === "favorites") return scores.get(r.id)?.score != null;
    if (filter === "quick") return r.tags.includes("quick") || (totalMinutes(r) ?? 99) <= 20;
    if (filter) return r.tags.includes(filter);
    return true;
  });
  // Favorites: highest family score first
  const recipes =
    filter === "favorites"
      ? [...filtered].sort((a, b) => (scores.get(b.id)?.score ?? 0) - (scores.get(a.id)?.score ?? 0))
      : filtered;

  // Desktop side panel: the chosen meal, or the first one
  const selectedId = one(params.meal) || recipes[0]?.id;
  const selected = selectedId ? await getRecipe(ctx.family.id, selectedId) : null;

  const filterHref = (f: string) => {
    const next = new URLSearchParams();
    if (f) next.set("filter", f);
    if (query) next.set("q", query);
    const s = next.toString();
    return s ? `/recipes?${s}` : "/recipes";
  };
  const mealHref = (id: string) => {
    const next = new URLSearchParams();
    if (filter) next.set("filter", filter);
    if (query) next.set("q", query);
    next.set("meal", id);
    return `/recipes?${next}`;
  };

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        title="Our meals"
        subtitle={`${all.length} meal${all.length === 1 ? "" : "s"} your family loves`}
        actions={
          <>
            <form action="/recipes" className="relative w-full lg:w-80">
              {filter && <input type="hidden" name="filter" value={filter} />}
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
              <input
                name="q"
                defaultValue={query}
                placeholder="Search your family's meals"
                aria-label="Search meals"
                className={`${INPUT_CLASS} pl-12`}
              />
            </form>
            {isParent && (
              <>
                <Link href="/recipes/import" className={buttonClass("primary")}>
                  <Icon name="plus" className="size-5" />
                  Add a meal
                </Link>
                <Link href="/recipes/new" className={`${buttonClass("secondary")} hidden lg:inline-flex`}>
                  Type it in
                </Link>
              </>
            )}
          </>
        }
      />

      <nav className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0" aria-label="Filter meals">
        <Link href={filterHref("")} className={chipClass(!filter)}>
          All
        </Link>
        {MEAL_SLOTS.map((s) => (
          <Link key={s} href={filterHref(s)} className={chipClass(filter === s)}>
            {SLOT_LABELS[s]}
          </Link>
        ))}
        {TAG_FILTERS.map((t) => (
          <Link key={t.key} href={filterHref(t.key)} className={chipClass(filter === t.key)}>
            {t.label}
          </Link>
        ))}
      </nav>

      {recipes.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 py-12 text-center">
          <Dish kind="tacos" className="size-28" />
          <p className="max-w-sm text-lg text-muted">
            {all.length === 0
              ? isParent
                ? "Add the meals your family already loves. They'll go on your weekly ballots."
                : "No meals yet. Ask a parent to add some!"
              : filter === "favorites"
                ? "No scores yet. Rate meals after you eat them, and vote each week; favorites show up here."
                : "No meals match that."}
          </p>
          {all.length === 0 && isParent && (
            <Link href="/recipes/import" className={buttonClass("primary", "lg")}>
              Add your first meal
            </Link>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem] xl:grid-cols-[1fr_24rem]">
          {/* content-start: with only a few meals, the rows keep their own height
              instead of stretching to match the side panel */}
          <ul className="grid grid-cols-1 content-start gap-2 sm:grid-cols-2">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <MealCard
                  recipe={recipe}
                  href={`/recipes/${recipe.id}`}
                  desktopHref={mealHref(recipe.id)}
                  selected={recipe.id === selected?.id}
                  showReview={isParent}
                  badge={<ScoreBadge score={scores.get(recipe.id)} />}
                />
              </li>
            ))}
          </ul>

          {selected && (
            <aside className="sticky top-8 hidden h-fit flex-col gap-5 rounded-[1.75rem] bg-white p-7 lg:flex">
              <span className="flex justify-center">
                <span className="flex size-44 items-center justify-center rounded-full bg-canvas">
                  <MealArt recipe={selected} className="size-[90%]" />
                </span>
              </span>
              <div>
                <h2 className="font-display text-3xl leading-tight">{selected.title}</h2>
                <p className="text-muted">{mealMeta(selected) || selected.meal_slots.map((s) => SLOT_LABELS[s]).join(" · ")}</p>
              </div>
              {selected.ingredients.length > 0 && (
                <div className="max-h-72 overflow-y-auto">
                  <IngredientRows ingredients={selected.ingredients.slice(0, 12)} />
                  {selected.ingredients.length > 12 && (
                    <p className="pt-2 text-sm text-muted">+{selected.ingredients.length - 12} more</p>
                  )}
                </div>
              )}
              <Link href={`/recipes/${selected.id}`} className={buttonClass("accent")}>
                Open the recipe
              </Link>
            </aside>
          )}
        </div>
      )}
    </>
  );
}
