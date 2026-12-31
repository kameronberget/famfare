import Link from "next/link";
import { Card } from "@/components/ui";
import { choresDueOn } from "@/lib/chores";
import type { FamilyContext } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

// Home's view of today's chores: a kid's own, or the family's progress for parents
export async function ChoresCard({ ctx, today }: { ctx: FamilyContext; today: string }) {
  const supabase = await createClient();
  const [{ data: chores }, { data: assignments }, { data: completions }] = await Promise.all([
    supabase.from("chores").select("id, title, notes, points, kind, pool_days").eq("family_id", ctx.family.id).is("archived_at", null),
    supabase.from("chore_assignments").select("chore_id, member_id, days").eq("family_id", ctx.family.id),
    supabase.from("chore_completions").select("id, chore_id, member_id, due_date").eq("family_id", ctx.family.id).eq("due_date", today),
  ]);
  if (!chores || chores.length === 0) return null;

  const due = choresDueOn(today, { chores, assignments: assignments ?? [], completions: completions ?? [] });
  const isKid = ctx.active.role === "child";
  const counted = isKid ? due.filter((d) => d.memberId === ctx.active.id) : due.filter((d) => d.memberId !== null);
  const left = counted.filter((d) => !d.completion).length;
  const extras = due.filter((d) => d.memberId === null && !d.completion).length;

  return (
    <Card tone="pistachio" className="flex flex-col justify-between gap-3">
      <div>
        <h2 className="font-display text-2xl leading-tight">Chores</h2>
        <p className="text-sm text-ink/80">
          {counted.length === 0
            ? "None scheduled today."
            : left === 0
              ? isKid
                ? "All done today. Nice work!"
                : "Every assigned chore is done today."
              : isKid
                ? `${left} left for you today.`
                : `${counted.length - left} of ${counted.length} done today.`}
          {extras > 0 && ` ${extras} extra ${extras === 1 ? "chore is" : "chores are"} up for grabs.`}
        </p>
      </div>
      <Link href="/chores" className="font-bold">
        {isKid && left > 0 ? "Do chores →" : "See chores →"}
      </Link>
    </Card>
  );
}
