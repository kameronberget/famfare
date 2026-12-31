"use client";

import { useActionState } from "react";
import Link from "next/link";
import { MEAL_SLOTS, SLOT_LABELS, type MealSlot } from "@/lib/meals";
import { Field, FormMessage, SubmitButton, TEXTAREA_CLASS } from "@/components/form";
import { buttonClass } from "@/components/ui";
import { saveRecipe } from "./actions";

export type RecipeFormValues = {
  id?: string;
  title: string;
  description: string;
  meal_slots: MealSlot[];
  servings: string;
  prep_minutes: string;
  cook_minutes: string;
  tags: string;
  ingredients: string;
  instructions: string;
  source_url: string;
  photoUrl: string | null;
};

const PANEL = "flex flex-col gap-5 rounded-[1.75rem] bg-white p-5 lg:p-7";

export function RecipeForm({ values }: { values: RecipeFormValues }) {
  const [state, action] = useActionState(saveRecipe, undefined);
  const cancelHref = values.id ? `/recipes/${values.id}` : "/recipes";

  return (
    <form action={action} className="flex flex-col gap-5">
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[22rem_1fr]">
        <div className={PANEL}>
          <Field label="Meal name" name="title" defaultValue={values.title} maxLength={120} required />

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">Good for</legend>
            <div className="flex flex-wrap gap-2">
              {MEAL_SLOTS.map((slot) => (
                <label
                  key={slot}
                  className="cursor-pointer rounded-full bg-field px-4 py-2 text-sm font-semibold transition has-[:checked]:bg-ink has-[:checked]:text-white"
                >
                  <input
                    type="checkbox"
                    name="meal_slots"
                    value={slot}
                    defaultChecked={values.meal_slots.includes(slot)}
                    className="sr-only"
                  />
                  {SLOT_LABELS[slot]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-3 gap-3">
            <Field label="Serves" name="servings" inputMode="decimal" defaultValue={values.servings} />
            <Field label="Prep min" name="prep_minutes" inputMode="numeric" defaultValue={values.prep_minutes} />
            <Field label="Cook min" name="cook_minutes" inputMode="numeric" defaultValue={values.cook_minutes} />
          </div>

          <Field label="Tags" name="tags" defaultValue={values.tags} placeholder="kid-favorite, quick" hint="Separate with commas" />

          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Photo</span>
            {values.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
              <img src={values.photoUrl} alt="" className="h-36 w-full rounded-2xl object-cover" />
            )}
            <input
              type="file"
              name="photo"
              accept="image/jpeg,image/png,image/webp,image/heic"
              className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-field file:px-4 file:py-2 file:font-semibold"
            />
            {values.photoUrl && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="remove_photo" className="accent-[var(--color-table)]" />
                Remove photo
              </label>
            )}
            <span className="text-xs text-muted">No photo? We&apos;ll draw one for you.</span>
          </div>

          <Field
            label="Source link"
            name="source_url"
            type="url"
            defaultValue={values.source_url}
            placeholder="https://"
            hint="Kept private to your family."
          />
        </div>

        <div className={PANEL}>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Ingredients
            <textarea
              name="ingredients"
              rows={9}
              defaultValue={values.ingredients}
              placeholder={"1 lb ground beef\n2 tbsp taco seasoning\n8 tortillas"}
              className={TEXTAREA_CLASS}
            />
            <span className="text-xs font-normal text-muted">
              One per line. Amounts and units are read automatically for the shopping list.
            </span>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Steps
            <textarea
              name="instructions"
              rows={8}
              defaultValue={values.instructions}
              placeholder={"Brown the beef.\nWarm the tortillas.\nBuild the tacos."}
              className={TEXTAREA_CLASS}
            />
            <span className="text-xs font-normal text-muted">One step per line.</span>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Notes
            <textarea name="description" rows={2} defaultValue={values.description} className={TEXTAREA_CLASS} />
          </label>
        </div>
      </div>

      <FormMessage state={state} />
      <div className="sticky bottom-24 z-10 flex gap-3 lg:static lg:justify-end">
        <Link href={cancelHref} className={buttonClass("secondary", "lg")}>
          Cancel
        </Link>
        <SubmitButton pendingText="Saving…" size="lg" className="flex-1 lg:flex-none">
          Save to our meals
        </SubmitButton>
      </div>
    </form>
  );
}
