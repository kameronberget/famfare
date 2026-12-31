import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Avatar } from "@/components/art";
import { SubmitButton } from "@/components/form";
import { Card } from "@/components/ui";
import { zonedToUtc } from "@/lib/calendar";
import { requireFamily, type Member } from "@/lib/dal";
import { getKidStandings, type KidStanding } from "@/lib/data/kid-points";
import { POINTS, WAYS_TO_EARN, type Level } from "@/lib/kid-points";
import { SLOT_LABELS, type MealSlot } from "@/lib/meals";
import { createClient } from "@/lib/supabase/server";
import { addDays, familyWeeks, formatDay } from "@/lib/weeks";
import { cancelCookRequest, decideCookRequest, requestToCook } from "./actions";

export const metadata: Metadata = { title: "Points · Famfare" };

// How far ahead kids can ask to help cook
const ASK_DAYS = 13;

export default function PointsPage() {
  return (
    <AppPage fallback="Counting points…">
      <Points />
    </AppPage>
  );
}

type EntryRow = {
  id: string;
  plan_date: string;
  meal_slot: string;
  custom_label: string | null;
  recipes: { title: string } | null;
};

const mealTitle = (e: EntryRow) => e.recipes?.title ?? e.custom_label ?? "A meal";
const mealWhen = (e: EntryRow, today: string) =>
  `${e.plan_date === today ? "Today" : formatDay(e.plan_date)} · ${SLOT_LABELS[e.meal_slot as MealSlot]}`;

function LevelBar({ level, total }: { level: Level; total: number }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-2">
        <span className="text-lg font-semibold">
          <span aria-hidden>{level.emoji}</span> Level {level.number}: {level.name}
        </span>
        <span className="font-display text-3xl">{total}</span>
      </div>
      <div className="h-4 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuenow={Math.round((level.next?.progress ?? 1) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to the next level">
        <div className="h-full rounded-full bg-sun" style={{ width: `${Math.max(4, Math.round((level.next?.progress ?? 1) * 100))}%` }} />
      </div>
      <span className="text-sm text-ink/70">
        {level.next ? `${level.next.toGo} more point${level.next.toGo === 1 ? "" : "s"} to ${level.next.name}` : "Top level. Amazing!"}
      </span>
    </div>
  );
}

function Leaderboard({ kids, standings }: { kids: Member[]; standings: Map<string, KidStanding> }) {
  const ranked = [...kids].sort((a, b) => (standings.get(b.id)?.thisWeek ?? 0) - (standings.get(a.id)?.thisWeek ?? 0));
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-2xl">This week</h2>
      <ol className="flex flex-col gap-2">
        {ranked.map((kid, i) => {
          const s = standings.get(kid.id);
          return (
            <li key={kid.id} className="flex items-center gap-3">
              <span className="w-6 text-center font-display text-lg">{i + 1}</span>
              <Avatar member={kid} className="size-10" label={false} />
              <span className="flex-1 font-semibold">{kid.display_name}</span>
              <span className="text-sm text-muted">{s?.level.emoji}</span>
              <span className="w-16 text-right font-display text-xl">{s?.thisWeek ?? 0}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

async function Points() {
  const ctx = await requireFamily();
  const isParent = ctx.active.role === "parent";
  const kids = ctx.members.filter((m) => m.role === "child");
  const { today, thisWeek } = familyWeeks(ctx.family);
  const weekStartIso = zonedToUtc(thisWeek, "00:00", ctx.family.timezone).toISOString();
  const supabase = await createClient();

  const [standings, { data: requests }, { data: upcoming }] = await Promise.all([
    getKidStandings(ctx.family.id, kids.map((k) => k.id).join(","), weekStartIso),
    supabase
      .from("cook_requests")
      .select("id, member_id, status, note, meal_plan_entries(id, plan_date, meal_slot, custom_label, recipes(title))")
      .eq("family_id", ctx.family.id)
      .in("status", ["pending", "approved", "declined", "cooked"])
      .order("created_at", { ascending: false })
      .limit(100),
    isParent
      ? Promise.resolve({ data: [] as (EntryRow & { id: string })[] })
      : supabase
          .from("meal_plan_entries")
          .select("id, plan_date, meal_slot, custom_label, recipes(title)")
          .eq("family_id", ctx.family.id)
          .gte("plan_date", today)
          .lte("plan_date", addDays(today, ASK_DAYS))
          .order("plan_date"),
  ]);

  const kidById = new Map(kids.map((k) => [k.id, k]));
  const live = (requests ?? []).filter((r) => r.meal_plan_entries);

  if (isParent) {
    const pending = live.filter((r) => r.status === "pending");
    // Approved and the meal's day has come: did they cook?
    const toConfirm = live.filter((r) => r.status === "approved" && r.meal_plan_entries!.plan_date <= today);
    const comingUp = live.filter((r) => r.status === "approved" && r.meal_plan_entries!.plan_date > today);

    return (
      <>
        <FamilyChrome ctx={ctx} />
        <PageHeader title="Kids' points" subtitle="Points for voting, rating meals, spotting what we're out of, and helping cook." />
        {kids.length === 0 ? (
          <Card className="py-10 text-center text-muted">Add your kids in Family settings to start their points.</Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_24rem]">
            <div className="flex flex-col gap-6">
              {(pending.length > 0 || toConfirm.length > 0) && (
                <Card tone="sun-soft" className="flex flex-col gap-4">
                  <h2 className="font-display text-2xl">Cooking helpers</h2>
                  <ul className="flex flex-col gap-3">
                    {[...toConfirm, ...pending].map((r) => {
                      const kid = kidById.get(r.member_id);
                      const entry = r.meal_plan_entries!;
                      const confirm = r.status === "approved";
                      return (
                        <li key={r.id} className="flex flex-col gap-3 rounded-[1.5rem] bg-white p-4 sm:flex-row sm:items-center">
                          <div className="flex flex-1 items-center gap-3">
                            {kid && <Avatar member={kid} className="size-11" label={false} />}
                            <div className="flex flex-col">
                              <span className="font-semibold">
                                {kid?.display_name ?? "A kid"} {confirm ? "was going to help make" : "wants to help make"} {mealTitle(entry)}
                              </span>
                              <span className="text-sm text-muted">{mealWhen(entry, today)}</span>
                              {r.note && <span className="text-sm">“{r.note}”</span>}
                            </div>
                          </div>
                          <form action={decideCookRequest} className="flex gap-2">
                            <input type="hidden" name="id" value={r.id} />
                            {confirm ? (
                              <>
                                <SubmitButton name="decision" value="cooked" pendingText="Saving…" className="!px-4 !py-2 text-sm">
                                  They did it! +{POINTS.cooking}
                                </SubmitButton>
                                <SubmitButton name="decision" value="not_cooked" variant="ghost" className="!px-3 !py-2 text-sm">
                                  Didn&apos;t happen
                                </SubmitButton>
                              </>
                            ) : (
                              <>
                                <SubmitButton name="decision" value="approved" pendingText="Saving…" className="!px-4 !py-2 text-sm">
                                  Yes!
                                </SubmitButton>
                                <SubmitButton name="decision" value="declined" variant="ghost" className="!px-3 !py-2 text-sm">
                                  Not this time
                                </SubmitButton>
                              </>
                            )}
                          </form>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              )}

              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {kids.map((kid) => {
                  const s = standings.get(kid.id)!;
                  return (
                    <li key={kid.id}>
                      <Card tone="butter" className="flex h-full flex-col gap-4">
                        <div className="flex items-center gap-3">
                          <Avatar member={kid} className="size-12" label={false} />
                          <span className="font-display text-2xl">{kid.display_name}</span>
                        </div>
                        <LevelBar level={s.level} total={s.total} />
                        <p className="text-sm">
                          {s.badges.filter((b) => b.earned).map((b) => b.emoji).join(" ") || "No badges yet"}
                        </p>
                      </Card>
                    </li>
                  );
                })}
              </ul>

              {comingUp.length > 0 && (
                <Card className="flex flex-col gap-2">
                  <h2 className="font-display text-xl">Helpers coming up</h2>
                  <ul className="flex flex-col gap-1 text-sm">
                    {comingUp.map((r) => (
                      <li key={r.id}>
                        <strong>{kidById.get(r.member_id)?.display_name}</strong>: {mealTitle(r.meal_plan_entries!)},{" "}
                        {mealWhen(r.meal_plan_entries!, today)}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
            <Leaderboard kids={kids} standings={standings} />
          </div>
        )}
      </>
    );
  }

  // A kid's own page
  const me = ctx.active;
  const s = standings.get(me.id)!;
  const myRequests = new Map(live.filter((r) => r.member_id === me.id).map((r) => [r.meal_plan_entries!.id, r]));

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader title={`${me.display_name}'s points`} subtitle="Help out around the kitchen and level up!" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex flex-col gap-6">
          <Card tone="butter" className="flex flex-col gap-4">
            <LevelBar level={s.level} total={s.total} />
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-2xl">Help make a meal</h2>
            <p className="text-sm text-muted">Ask to help cook something on the menu. A parent says yes, and you earn {POINTS.cooking} points when you do it!</p>
            {(upcoming ?? []).length === 0 ? (
              <p className="text-sm">No meals planned yet. Check back after this week&apos;s vote.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(upcoming ?? []).map((entry) => {
                  const request = myRequests.get(entry.id);
                  return (
                    <li key={entry.id} className="flex items-center gap-3 rounded-2xl bg-canvas px-4 py-3">
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-semibold">{mealTitle(entry)}</span>
                        <span className="text-sm text-muted">{mealWhen(entry, today)}</span>
                      </div>
                      {!request ? (
                        <form action={requestToCook}>
                          <input type="hidden" name="entryId" value={entry.id} />
                          <SubmitButton pendingText="Asking…" className="!px-4 !py-2 text-sm">
                            I want to help!
                          </SubmitButton>
                        </form>
                      ) : request.status === "pending" ? (
                        <form action={cancelCookRequest} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={request.id} />
                          <span className="text-sm font-semibold">Asked ⏳</span>
                          <button type="submit" className="text-xs text-muted underline">
                            Take back
                          </button>
                        </form>
                      ) : (
                        <span className="text-sm font-semibold">
                          {request.status === "approved" ? "You're cooking! 🎉" : request.status === "cooked" ? `Done! +${POINTS.cooking}` : "Not this time"}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-2xl">Badges</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {s.badges.map((b) => (
                <li key={b.key} className={`flex flex-col items-center gap-1 rounded-2xl p-3 text-center ${b.earned ? "bg-sun-soft" : "bg-canvas opacity-50"}`}>
                  <span className="text-3xl" aria-hidden>
                    {b.emoji}
                  </span>
                  <span className="text-sm font-semibold">{b.name}</span>
                  <span className="text-xs text-muted">{b.earned ? "Earned!" : b.detail}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-2xl">Ways to earn</h2>
            <ul className="flex flex-col gap-2">
              {WAYS_TO_EARN.map((w) => (
                <li key={w.kind} className="flex items-center gap-3">
                  <span className="w-14 rounded-full bg-sun px-2 py-1 text-center font-display">{w.points}</span>
                  <span className="flex flex-col">
                    <span className="font-semibold">{w.label}</span>
                    <span className="text-xs text-muted">{w.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          {kids.length > 1 && <Leaderboard kids={kids} standings={standings} />}
          {s.recent.length > 0 && (
            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-xl">Recent points</h2>
              <ul className="flex flex-col gap-1 text-sm">
                {s.recent.map((e) => (
                  <li key={e.id} className="flex justify-between gap-2">
                    <span className="truncate">{e.label}</span>
                    <span className="font-semibold">+{e.points}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
