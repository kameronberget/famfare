import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { requireParentMode } from "@/lib/dal";
import { getRecipe } from "@/lib/data/recipes";
import { RecipeForm } from "../../recipe-form";

export const metadata: Metadata = { title: "Edit recipe · Famfare" };

export default function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  return (
    <AppPage fallback="Loading recipe…">
      <EditRecipe params={params} />
    </AppPage>
  );
}

async function EditRecipe({ params }: Pick<PageProps<"/recipes/[id]/edit">, "params">) {
  const ctx = await requireParentMode();
  const { id } = await params;
  const recipe = await getRecipe(ctx.family.id, id);
  if (!recipe) notFound();

  const asText = (n: number | null) => (n === null ? "" : String(Number(n)));

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: `/recipes/${recipe.id}`, label: "Back to the meal" }} title={recipe.extraction_status === "needs_review" ? "Check the details" : "Edit meal"} />
      {recipe.extraction_status === "needs_review" && (
        <p className="rounded-[1.75rem] bg-sun-soft p-5">
          <strong>Imported{recipe.source_name ? ` from ${recipe.source_name}` : ""}.</strong> Check the ingredients and
          steps, pick which meals it&apos;s good for, then save.
        </p>
      )}
      <RecipeForm
        values={{
          id: recipe.id,
          title: recipe.title,
          description: recipe.description ?? "",
          meal_slots: recipe.meal_slots,
          servings: asText(recipe.servings),
          prep_minutes: asText(recipe.prep_minutes),
          cook_minutes: asText(recipe.cook_minutes),
          tags: recipe.tags.join(", "),
          ingredients: recipe.ingredients.map((i) => i.raw_text).join("\n"),
          instructions: recipe.instructions.map((s) => s.text).join("\n"),
          source_url: recipe.source_url ?? "",
          photoUrl: recipe.photoUrl,
        }}
      />
    </>
  );
}
