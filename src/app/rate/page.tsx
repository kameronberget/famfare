import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Avatar, MealArt } from "@/components/art";
import { buttonClass, Card } from "@/components/ui";
import { requireFamily } from "@/lib/dal";
import { SLOT_LABELS, type MealSlot } from "@/lib/meals";
import { createClient } from "@/lib/supabase/server";
import { addDays, formatDay, todayIn } from "@/lib/weeks";
import { POINTS } from "@/lib/kid-points";
import { StarRating } from "./star-rating";

export const metadata: Metadata = { title: "Rate our meals · Famfare" };

// Matches the database's rating window
const RATE_DAYS = 7;

export default function RatePage() {
  return (
    <AppPage fallback="Finding this week's meals…">
      <RateMeals />
    </AppPage>
  );
}

async function RateMeals() {
  const ctx = await requireFamily();
  const today = todayIn(ctx.family.timezone);
  const supabase = await createClient();

  const [{ data: entries }, { data: mine }] = await Promise.all([
    supabase
      .from("meal_plan_entries")
      .select("id, plan_date, meal_slot, recipe_id, recipes(title, meal_slots)")
      .eq("family_id", ctx.family.id)
      .not("recipe_id", "is", null)
      .gte("plan_date", addDays(today, -RATE_DAYS))
      .lte("plan_date", today)
      .order("plan_date", { ascending: false }),
    supabase
      .from("meal_ratings")
      .select("meal_plan_entry_id, stars")
      .eq("family_id", ctx.family.id)
      .eq("member_id", ctx.active.id),
  ]);

  const myStars = new Map((mine ?? []).map((r) => [r.meal_plan_entry_id, r.stars]));
  const slotOrder: MealSlot[] = ["dinner", "lunch", "breakfast", "snack"];
  const meals = (entries ?? [])
    .filter((e) => e.recipes)
    .sort((a, b) => b.plan_date.localeCompare(a.plan_date) || slotOrder.indexOf(a.meal_slot as MealSlot) - slotOrder.indexOf(b.meal_slot as MealSlot));
  const days = new Map<string, typeof meals>();
  for (const meal of meals) days.set(meal.plan_date, [...(days.get(meal.plan_date) ?? []), meal]);
  const left = meals.filter((m) => !myStars.has(m.id)).length;

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        title="How were the meals?"
        subtitle={
          <span className="flex items-center gap-2">
            <Avatar member={ctx.active} className="size-7" label={false} />
            Rating as {ctx.active.display_name}
            {meals.length > 0 && (left === 0 ? " · all done, thank you!" : ` · ${left} to go`)}
            {ctx.active.role === "child" && left > 0 && ` · +${POINTS.rating} points each`}
          </span>
        }
        actions={
          <Link href="/who" className={buttonClass("secondary", "sm")}>
            Not {ctx.active.display_name}?
          </Link>
        }
      />

      {days.size === 0 ? (
        <Card className="py-10 text-center text-muted">
          No meals from the past week to rate yet. Once the week&apos;s plan is set, come back after you eat.
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          {[...days.entries()].map(([day, dayMeals]) => (
            <section key={day} className="flex flex-col gap-2">
              <h2 className="font-display text-xl">{day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : formatDay(day, "long")}</h2>
              <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {dayMeals.map((meal) => (
                  <li key={meal.id} className="flex items-center gap-4 rounded-[1.75rem] bg-white p-4">
                    <span className="flex size-20 shrink-0 items-center justify-center rounded-full bg-canvas">
                      <MealArt recipe={{ title: meal.recipes!.title, meal_slots: meal.recipes!.meal_slots }} className="size-[88%]" />
                    </span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="text-xs font-semibold text-muted uppercase">{SLOT_LABELS[meal.meal_slot as MealSlot]}</p>
                      <Link href={`/recipes/${meal.recipe_id}`} className="truncate font-display text-xl leading-tight">
                        {meal.recipes!.title}
                      </Link>
                      <StarRating entryId={meal.id} recipeId={meal.recipe_id!} stars={myStars.get(meal.id) ?? null} title={meal.recipes!.title} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
