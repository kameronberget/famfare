import Link from "next/link";
import { Card } from "@/components/ui";
import type { FamilyContext } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/weeks";

// Home's nudge to rate the past week's meals, for whoever is using the device.
// Hidden when there's nothing to rate.
export async function RateCard({ ctx, today }: { ctx: FamilyContext; today: string }) {
  const supabase = await createClient();
  const [{ data: entries }, { data: mine }] = await Promise.all([
    supabase
      .from("meal_plan_entries")
      .select("id")
      .eq("family_id", ctx.family.id)
      .not("recipe_id", "is", null)
      .gte("plan_date", addDays(today, -7))
      .lte("plan_date", today),
    supabase.from("meal_ratings").select("meal_plan_entry_id").eq("family_id", ctx.family.id).eq("member_id", ctx.active.id),
  ]);
  if (!entries || entries.length === 0) return null;

  const rated = new Set((mine ?? []).map((r) => r.meal_plan_entry_id));
  const left = entries.filter((e) => !rated.has(e.id)).length;

  return (
    <Card tone="lavender" className="flex flex-col justify-between gap-3">
      <div>
        <h2 className="font-display text-2xl leading-tight">How were the meals?</h2>
        <p className="text-sm text-ink/80">
          {left > 0
            ? `${ctx.active.display_name}, give ${left === 1 ? "1 meal" : `${left} meals`} from this week some stars.`
            : "Thanks for rating this week's meals!"}
        </p>
      </div>
      <Link href="/rate" className="font-bold">
        {left > 0 ? "Rate meals →" : "See your ratings →"}
      </Link>
    </Card>
  );
}
