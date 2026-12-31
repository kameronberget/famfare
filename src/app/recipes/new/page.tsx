import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { requireParentMode } from "@/lib/dal";
import { RecipeForm } from "../recipe-form";

export const metadata: Metadata = { title: "Add recipe · Famfare" };

export default function NewRecipePage() {
  return (
    <AppPage>
      <NewRecipe />
    </AppPage>
  );
}

async function NewRecipe() {
  const ctx = await requireParentMode();
  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: "/recipes", label: "Our meals" }} title="Type in a meal" subtitle="Or paste a link to import one instead." />
      <RecipeForm
        values={{
          title: "",
          description: "",
          meal_slots: ["dinner"],
          servings: "4",
          prep_minutes: "",
          cook_minutes: "",
          tags: "",
          ingredients: "",
          instructions: "",
          source_url: "",
          photoUrl: null,
        }}
      />
    </>
  );
}
