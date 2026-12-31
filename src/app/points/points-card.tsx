import Link from "next/link";
import { Avatar } from "@/components/art";
import { Card } from "@/components/ui";
import { zonedToUtc } from "@/lib/calendar";
import type { FamilyContext, Member } from "@/lib/dal";
import { getKidStandings, type KidStanding } from "@/lib/data/kid-points";
import { createClient } from "@/lib/supabase/server";
import { familyWeeks } from "@/lib/weeks";

const MEDALS = ["🥇", "🥈", "🥉"];

// This week's points, highest first; ties share a rank
function Leaderboard({ kids, standings, activeId }: { kids: Member[]; standings: Map<string, KidStanding>; activeId: string }) {
  const ranked = [...kids].sort(
    (a, b) =>
      (standings.get(b.id)?.thisWeek ?? 0) - (standings.get(a.id)?.thisWeek ?? 0) || a.display_name.localeCompare(b.display_name),
  );
  return (
    <ol className="flex flex-col gap-1" aria-label="This week's leaderboard">
      {ranked.map((kid) => {
        const points = standings.get(kid.id)?.thisWeek ?? 0;
        const rank = ranked.findIndex((k) => (standings.get(k.id)?.thisWeek ?? 0) === points);
        return (
          <li
            key={kid.id}
            className={`flex items-center gap-2 rounded-full px-2 py-1 text-sm ${kid.id === activeId ? "bg-white/70 font-semibold" : ""}`}
          >
            <span className="w-6 text-center text-base leading-none" aria-label={`Rank ${rank + 1}`}>
              {points > 0 && rank < MEDALS.length ? MEDALS[rank] : rank + 1}
            </span>
            <Avatar member={kid} className="size-6" label={false} />
            <span className="min-w-0 flex-1 truncate">{kid.display_name}</span>
            <span className="font-display tabular-nums">{points}</span>
          </li>
        );
      })}
    </ol>
  );
}

// Home's way into the game (and into /points on phones, where the tab bar is
// full): the week's leaderboard, plus a kid's level or a parent's waiting asks.
export async function PointsCard({ ctx }: { ctx: FamilyContext }) {
  const kids = ctx.members.filter((m) => m.role === "child");
  if (kids.length === 0) return null;

  const { thisWeek } = familyWeeks(ctx.family);
  const standings = await getKidStandings(
    ctx.family.id,
    kids.map((k) => k.id).join(","),
    zonedToUtc(thisWeek, "00:00", ctx.family.timezone).toISOString(),
  );

  if (ctx.active.role === "child") {
    const s = standings.get(ctx.active.id);
    if (!s) return null;
    return (
      <Card tone="sun-soft" className="flex flex-col justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl leading-tight">
            <span aria-hidden>{s.level.emoji}</span> {s.total} points
          </h2>
          <p className="text-sm text-ink/80">
            {s.level.name}
            {s.level.next ? ` · ${s.level.next.toGo} to ${s.level.next.name}` : ""}
          </p>
        </div>
        {kids.length > 1 && <Leaderboard kids={kids} standings={standings} activeId={ctx.active.id} />}
        <Link href="/points" className="font-bold">
          Earn more →
        </Link>
      </Card>
    );
  }

  const supabase = await createClient();
  const { count: waiting } = await supabase
    .from("cook_requests")
    .select("id", { count: "exact", head: true })
    .eq("family_id", ctx.family.id)
    .eq("status", "pending");

  return (
    <Card tone="sun-soft" className="flex flex-col justify-between gap-3">
      <div>
        <h2 className="font-display text-2xl leading-tight">Kids&apos; points</h2>
        <p className="text-sm text-ink/80">
          {waiting ? `${waiting} cooking ${waiting === 1 ? "ask needs" : "asks need"} your answer.` : "This week's leaders"}
        </p>
      </div>
      <Leaderboard kids={kids} standings={standings} activeId={ctx.active.id} />
      <Link href="/points" className="font-bold">
        {waiting ? "Answer →" : "See points →"}
      </Link>
    </Card>
  );
}
