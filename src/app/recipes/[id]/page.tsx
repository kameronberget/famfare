import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { DISH_COLORS, MealArt, dishFor } from "@/components/art";
import { SubmitButton } from "@/components/form";
import { IngredientRows, mealMeta } from "@/components/meal-card";
import { FamilyScoreCard } from "@/components/meal-score";
import { buttonClass, Card } from "@/components/ui";
import { requireFamily } from "@/lib/dal";
import { getRecipeScores } from "@/lib/data/meal-scores";
import { getRecipe } from "@/lib/data/recipes";
import { SLOT_LABELS } from "@/lib/meals";
import { archiveRecipe } from "../actions";

export const metadata: Metadata = { title: "Meal · Famfare" };

export default function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  return (
    <AppPage fallback="Loading the recipe…">
      <Recipe params={params} />
    </AppPage>
  );
}

async function Recipe({ params }: Pick<PageProps<"/recipes/[id]">, "params">) {
  const ctx = await requireFamily();
  const { id } = await params;
  const [recipe, scores] = await Promise.all([getRecipe(ctx.family.id, id), getRecipeScores(ctx.family, ctx.members)]);
  if (!recipe) notFound();
  const isParent = ctx.active.role === "parent";

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        back={{ href: "/recipes", label: "All meals" }}
        title={recipe.title}
        subtitle={[recipe.meal_slots.map((s) => SLOT_LABELS[s]).join(" · "), mealMeta(recipe)].filter(Boolean).join(" · ")}
        actions={
          isParent && (
            <>
              <Link href={`/recipes/${recipe.id}/edit`} className={buttonClass("primary")}>
                Edit
              </Link>
              <form action={archiveRecipe}>
                <input type="hidden" name="id" value={recipe.id} />
                <SubmitButton variant="secondary" pendingText="Removing…">
                  Remove
                </SubmitButton>
              </form>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[24rem_1fr] lg:gap-6">
        <div className="flex flex-col gap-5">
          <Card tone="none" className={`flex flex-col items-center gap-4 ${DISH_COLORS[dishFor(recipe)]}`}>
            <span className="flex size-52 items-center justify-center rounded-full bg-white lg:size-60">
              <MealArt recipe={recipe} className="size-[90%]" />
            </span>
            {recipe.tags.length > 0 && (
              <ul className="flex flex-wrap justify-center gap-2">
                {recipe.tags.map((tag) => (
                  <li key={tag} className="rounded-full bg-white/80 px-3 py-1 text-sm font-semibold">
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <FamilyScoreCard score={scores.get(recipe.id)} />
          {recipe.ingredients.length > 0 && (
            <Card>
              <h2 className="font-display text-2xl">Ingredients</h2>
              <IngredientRows ingredients={recipe.ingredients} />
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-5">
          {recipe.description && (
            <Card tone="sun-soft">
              <p className="text-lg">{recipe.description}</p>
            </Card>
          )}
          <Card className="flex flex-col gap-4">
            <h2 className="font-display text-2xl">Steps</h2>
            {recipe.instructions.length === 0 ? (
              <p className="text-muted">No steps yet.</p>
            ) : (
              <ol className="flex flex-col gap-4">
                {recipe.instructions.map((s) => (
                  <li key={s.step} className="flex gap-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sun font-display text-lg">
                      {s.step}
                    </span>
                    <span className="pt-1.5 text-lg leading-relaxed">{s.text}</span>
                  </li>
                ))}
              </ol>
            )}
            {recipe.source_url && (
              <a href={recipe.source_url} target="_blank" rel="noopener noreferrer" className="font-bold text-table">
                View original recipe{recipe.source_name ? ` on ${recipe.source_name}` : ""} ↗
              </a>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
