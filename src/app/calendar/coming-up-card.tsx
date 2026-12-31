import Link from "next/link";
import { Card } from "@/components/ui";
import { localDate, timeLabel } from "@/lib/calendar";
import type { FamilyContext } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDay } from "@/lib/weeks";

// Home's peek at the family calendar, and the way in on phones (the tab bar is full)
export async function ComingUpCard({ ctx, today }: { ctx: FamilyContext; today: string }) {
  const isParent = ctx.active.role === "parent";
  const supabase = await createClient();
  const now = new Date().toISOString();

  let query = supabase
    .from("calendar_events")
    .select("id, title, starts_at, ends_at, all_day")
    .eq("family_id", ctx.family.id)
    .is("cancelled_at", null)
    .gte("starts_at", now)
    .order("starts_at")
    .limit(3);
  if (!isParent) query = query.eq("visibility", "family");

  const [{ data: events }, { count: waiting }] = await Promise.all([
    query,
    isParent
      ? supabase.from("event_suggestions").select("id", { count: "exact", head: true }).eq("status", "pending").gte("starts_at", now)
      : Promise.resolve({ count: 0 }),
  ]);
  const timezone = ctx.family.timezone;

  return (
    <Card tone="butter" className="flex flex-col gap-3">
      <h2 className="font-display text-2xl leading-tight">Coming up</h2>
      {events && events.length > 0 ? (
        <ul className="flex flex-col gap-1.5 text-sm">
          {events.map((e) => {
            const day = localDate(e.starts_at, timezone);
            return (
              <li key={e.id} className="flex gap-2">
                <span className="w-24 shrink-0 font-semibold">{day === today ? "Today" : formatDay(day)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {e.title} <span className="text-ink/60">· {timeLabel(e, timezone)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-ink/80">Nothing on the family calendar yet.</p>
      )}
      <Link href="/calendar" className="font-bold">
        {waiting ? `Review ${waiting} from your email →` : "Open the calendar →"}
      </Link>
    </Card>
  );
}
