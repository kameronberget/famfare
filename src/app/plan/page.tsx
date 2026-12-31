import type { ReactNode } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Avatar, Dish, MealArt } from "@/components/art";
import { LiveRefresh } from "@/components/live-refresh";
import { SubmitButton } from "@/components/form";
import { buttonClass, Card, chipClass } from "@/components/ui";
import { requireParentMode, type Member } from "@/lib/dal";
import { listRecipes } from "@/lib/data/recipes";
import { getBallot, getPlanEntries, getWeek, isVotingOpen, type BallotOption } from "@/lib/data/weeks";
import { MEAL_SLOTS, SLOT_LABELS, type MealSlot } from "@/lib/meals";
import { suggestPlan } from "@/lib/plan";
import { familyWeeks, formatWeek, weekDays } from "@/lib/weeks";
import { closeVoting, openVoting, reopenVoting, setVeto, startWeek } from "./actions";
import { BallotBuilder, PlanGrid, type GridChoice } from "./plan-forms";

export const metadata: Metadata = { title: "Plan the week · Famfare" };

export default function PlanPage({ searchParams }: PageProps<"/plan">) {
  return (
    <AppPage fallback="Loading the plan…">
      <Plan searchParams={searchParams} />
    </AppPage>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="flex items-center gap-3 font-display text-2xl">
        <span className="flex size-9 items-center justify-center rounded-full bg-sun text-lg">{n}</span>
        {title}
      </h2>
      {children}
    </Card>
  );
}

async function Plan({ searchParams }: Pick<PageProps<"/plan">, "searchParams">) {
  const ctx = await requireParentMode();
  const { thisWeek, nextWeek } = familyWeeks(ctx.family);
  const { week: weekParam } = await searchParams;
  const weekStart = weekParam === thisWeek ? thisWeek : nextWeek;

  const [week, recipes] = await Promise.all([getWeek(ctx.family.id, weekStart), listRecipes(ctx.family.id)]);
  const [options, entries] = week ? await Promise.all([getBallot(week.id), getPlanEntries(week.id)]) : [[], []];

  const librarySlots = MEAL_SLOTS.filter((s) => recipes.some((r) => r.meal_slots.includes(s)));
  const builderSlots: MealSlot[] = librarySlots.length > 0 ? librarySlots : ["dinner"];
  const voteCounts = Object.fromEntries(options.map((o) => [`${o.meal_slot}:${o.recipe_id}`, o.vote_count]));
  const voted = new Set(options.flatMap((o) => o.voter_member_ids));
  const deciding = week && (week.status === "planned" || week.status === "locked" || (week.status === "voting" && !isVotingOpen(week)));

  const title = !week
    ? "Plan the week"
    : week.status === "draft"
      ? "Build the ballot"
      : isVotingOpen(week)
        ? "Voting is open"
        : "The table has spoken";
  const subtitle = [
    formatWeek(weekStart),
    week && week.status !== "draft" && `${voted.size} of ${ctx.members.length} voted`,
    ...options.filter((o) => o.vetoed).map((o) => `${o.title} vetoed${o.veto_reason ? ` (${o.veto_reason})` : ""}`),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <LiveRefresh familyId={ctx.family.id} tables={["meal_weeks"]} />

      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            <Link href={`/plan?week=${thisWeek}`} className={chipClass(weekStart === thisWeek)}>
              This week
            </Link>
            <Link href={`/plan?week=${nextWeek}`} className={chipClass(weekStart === nextWeek)}>
              Next week
            </Link>
            {week?.status === "planned" && (
              <Link href={`/list?week=${week.week_start}`} className={buttonClass("primary")}>
                Make the shopping list
              </Link>
            )}
          </>
        }
      />

      {recipes.length === 0 && (
        <Card tone="sun-soft">
          Your library is empty.{" "}
          <Link href="/recipes/import" className="font-bold text-table">
            Add a few meals
          </Link>{" "}
          first, then put them on the ballot.
        </Card>
      )}

      {!week && (
        <Card className="flex flex-col items-center gap-5 py-12 text-center">
          <Dish kind="tacos" className="size-32" />
          <p className="max-w-md text-lg text-muted">
            No ballot for the {formatWeek(weekStart).toLowerCase()} yet. Pick a few favorites and let everyone vote.
          </p>
          <form action={startWeek}>
            <input type="hidden" name="weekStart" value={weekStart} />
            <SubmitButton size="lg" pendingText="Starting…">
              Start the ballot
            </SubmitButton>
          </form>
        </Card>
      )}

      {week?.status === "draft" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_20rem]">
          <Step n={1} title="Pick what's on the ballot">
            <p className="text-muted">Choose a few options for each meal. Everyone votes on these.</p>
            <BallotBuilder
              weekId={week.id}
              slots={builderSlots}
              recipes={recipes}
              selected={options.map((o) => `${o.meal_slot}:${o.recipe_id}`)}
              voteCounts={voteCounts}
            />
          </Step>
          <Step n={2} title="Open voting">
            <p className="text-muted">
              {options.length === 0
                ? "Save at least one option first."
                : `${options.length} option${options.length === 1 ? "" : "s"} on the ballot. Everyone gets a nudge when it opens.`}
            </p>
            <form action={openVoting}>
              <input type="hidden" name="weekId" value={week.id} />
              <SubmitButton disabled={options.length === 0} size="lg" pendingText="Opening…" className="w-full">
                Open voting
              </SubmitButton>
            </form>
          </Step>
        </div>
      )}

      {week && isVotingOpen(week) && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_22rem]">
          <Tallies options={options} />
          <div className="flex flex-col gap-5">
            <VotingProgress options={options} members={ctx.members} />
            <form action={closeVoting}>
              <input type="hidden" name="weekId" value={week.id} />
              <SubmitButton size="lg" pendingText="Closing…" className="w-full">
                Close voting and plan
              </SubmitButton>
            </form>
            <details className="rounded-[1.75rem] bg-white p-5">
              <summary className="cursor-pointer font-bold">Change the ballot</summary>
              <div className="mt-4">
                <BallotBuilder
                  weekId={week.id}
                  slots={builderSlots}
                  recipes={recipes}
                  selected={options.map((o) => `${o.meal_slot}:${o.recipe_id}`)}
                  voteCounts={voteCounts}
                />
              </div>
            </details>
          </div>
        </div>
      )}

      {week && deciding && (
        <>
          {week.status === "planned" && (
            <Card tone="pistachio" className="py-4 lg:py-5">
              <strong>This week is planned.</strong> Tap any day to change it, then save again.
            </Card>
          )}
          <PlanEditor
            weekId={week.id}
            weekStart={week.week_start}
            options={options}
            entries={entries}
            recipes={recipes}
            members={ctx.members}
          />
          <form action={reopenVoting} className="self-start">
            <input type="hidden" name="weekId" value={week.id} />
            <SubmitButton variant="ghost" pendingText="Reopening…">
              Reopen voting
            </SubmitButton>
          </form>
        </>
      )}
    </>
  );
}

function VotingProgress({ options, members }: { options: BallotOption[]; members: Member[] }) {
  const voted = new Set(options.flatMap((o) => o.voter_member_ids));
  return (
    <Card tone="table" className="flex flex-col gap-4">
      <h2 className="font-display text-2xl">
        {voted.size} of {members.length} voted
      </h2>
      <ul className="flex flex-col gap-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar member={m} className="size-10" label={false} />
            <span className="flex-1 font-semibold">{m.display_name}</span>
            <span className={voted.has(m.id) ? "text-sun" : "text-mint"}>{voted.has(m.id) ? "Voted" : "Waiting"}</span>
          </li>
        ))}
      </ul>
      <Link href="/vote" className={buttonClass("accent")}>
        Vote now
      </Link>
    </Card>
  );
}

function Tallies({ options }: { options: BallotOption[] }) {
  const slots = MEAL_SLOTS.filter((s) => options.some((o) => o.meal_slot === s));
  return (
    <div className="flex flex-col gap-5">
      {slots.map((slot) => {
        const ranked = options
          .filter((o) => o.meal_slot === slot)
          .sort((a, b) => b.vote_count - a.vote_count || a.title.localeCompare(b.title));
        const max = Math.max(1, ...ranked.map((o) => o.vote_count));
        return (
          <Card key={slot} className="flex flex-col gap-4">
            <h2 className="font-display text-2xl">{SLOT_LABELS[slot]}</h2>
            <ul className="flex flex-col gap-3">
              {ranked.map((o) => (
                <li key={o.option_id} className="flex items-center gap-4">
                  <MealArt recipe={{ title: o.title, meal_slots: [o.meal_slot], photoUrl: o.photoUrl }} className="size-14" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`truncate font-semibold ${o.vetoed ? "text-muted line-through" : ""}`}>{o.title}</span>
                      <span className="shrink-0 text-sm font-bold tabular-nums">
                        {o.vote_count} vote{o.vote_count === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-field">
                      <div
                        className={`h-full rounded-full ${o.vetoed ? "bg-muted/30" : "bg-table"}`}
                        style={{ width: `${(o.vote_count / max) * 100}%` }}
                      />
                    </div>
                    <form action={setVeto} className="flex items-center gap-2">
                      <input type="hidden" name="optionId" value={o.option_id} />
                      {o.vetoed ? (
                        <>
                          <span className="flex-1 text-xs font-semibold text-[#9b1c35]">
                            Vetoed{o.veto_reason ? `: ${o.veto_reason}` : ""}
                          </span>
                          <input type="hidden" name="veto" value="0" />
                          <button type="submit" className="text-xs font-bold">
                            Undo veto
                          </button>
                        </>
                      ) : (
                        <>
                          <input
                            name="reason"
                            placeholder="Veto reason (e.g. allergy)"
                            aria-label={`Reason to veto ${o.title}`}
                            className="min-w-0 flex-1 rounded-full bg-field px-3 py-1 text-xs outline-none"
                          />
                          <input type="hidden" name="veto" value="1" />
                          <button type="submit" className="text-xs font-bold text-[#9b1c35]">
                            Veto
                          </button>
                        </>
                      )}
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

function PlanEditor({
  weekId,
  weekStart,
  options,
  entries,
  recipes,
  members,
}: {
  weekId: string;
  weekStart: string;
  options: BallotOption[];
  entries: Awaited<ReturnType<typeof getPlanEntries>>;
  recipes: Awaited<ReturnType<typeof listRecipes>>;
  members: Member[];
}) {
  const days = weekDays(weekStart);
  const slotsInUse = MEAL_SLOTS.filter(
    (s) => options.some((o) => o.meal_slot === s) || entries.some((e) => e.meal_slot === s),
  );
  const slots: MealSlot[] = slotsInUse.length > 0 ? slotsInUse : ["dinner"];

  const suggestions = suggestPlan(
    options.map((o) => ({
      recipe_id: o.recipe_id,
      title: o.title,
      meal_slot: o.meal_slot,
      vote_count: o.vote_count,
      vetoed: o.vetoed,
    })),
    slots,
    days.length,
  );

  // Saved plan wins; otherwise pre-fill from the vote
  const defaults: Record<string, string> = {};
  if (entries.length > 0) {
    for (const e of entries) {
      defaults[`${e.plan_date}:${e.meal_slot}`] = e.recipe_id ? `recipe:${e.recipe_id}` : `label:${e.custom_label}`;
    }
  } else {
    for (const s of suggestions) {
      s.picks.forEach((recipeId, i) => {
        if (recipeId) defaults[`${days[i]}:${s.slot}`] = `recipe:${recipeId}`;
      });
    }
  }

  const choices = Object.fromEntries(
    MEAL_SLOTS.map((slot) => {
      const ballot = options
        .filter((o) => o.meal_slot === slot && !o.vetoed)
        .sort((a, b) => b.vote_count - a.vote_count || a.title.localeCompare(b.title));
      const onBallot = new Set(ballot.map((o) => o.recipe_id));
      const voted: GridChoice[] = ballot.map((o) => ({
        value: `recipe:${o.recipe_id}`,
        label: `${o.title} (${o.vote_count} vote${o.vote_count === 1 ? "" : "s"})`,
        title: o.title,
        voters: o.voter_member_ids,
      }));
      const other: GridChoice[] = recipes
        .filter((r) => r.meal_slots.includes(slot) && !onBallot.has(r.id))
        .map((r) => ({ value: `recipe:${r.id}`, label: r.title, title: r.title }));
      return [slot, { voted, other }];
    }),
  ) as Record<MealSlot, { voted: GridChoice[]; other: GridChoice[] }>;

  return (
    <PlanGrid
      weekId={weekId}
      days={days}
      slots={slots}
      defaults={defaults}
      choices={choices}
      ties={entries.length > 0 ? [] : suggestions.flatMap((s) => (s.tie ? [{ slot: s.slot, ...s.tie }] : []))}
      members={members}
    />
  );
}
