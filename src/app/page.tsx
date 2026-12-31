import Link from "next/link";
import { AppPage, FamilyChrome } from "@/components/app-shell";
import { Dish, MealArt, dishFor, type DishKind } from "@/components/art";
import { LiveRefresh } from "@/components/live-refresh";
import { Plate } from "@/components/plate";
import { buttonClass, Card } from "@/components/ui";
import { requireFamily, type FamilyContext } from "@/lib/dal";
import { getListForWeek, getListItems } from "@/lib/data/lists";
import { getBallot, getPlanEntries, getUpcomingWeeks, isVotingOpen, type BallotOption, type MealWeek, type PlanEntry } from "@/lib/data/weeks";
import { MEAL_SLOTS, SLOT_LABELS } from "@/lib/meals";
import { familyWeeks, formatDay, formatWeek, weekDays } from "@/lib/weeks";
import { ComingUpCard } from "./calendar/coming-up-card";
import { ChoresCard } from "./chores/chores-card";
import { HomeImportCard } from "./home-import-card";
import { PointsCard } from "./points/points-card";
import { RateCard } from "./rate/rate-card";

export default function Home() {
  return (
    <AppPage fallback="Setting the table…">
      <FamilyHome />
    </AppPage>
  );
}

function longDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function timeLabel(iso: string, timezone: string) {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" });
}

async function FamilyHome() {
  const ctx = await requireFamily();
  const isParent = ctx.active.role === "parent";
  const { today, thisWeek } = familyWeeks(ctx.family);
  const weeks = await getUpcomingWeeks(ctx.family.id, thisWeek);
  const votingWeek = weeks.find((w) => w.status === "voting");
  const plannedWeek = weeks.find((w) => w.status === "planned" || w.status === "locked");

  const [ballot, plan, list] = await Promise.all([
    votingWeek ? getBallot(votingWeek.id) : Promise.resolve([] as BallotOption[]),
    plannedWeek ? getPlanEntries(plannedWeek.id) : Promise.resolve([] as PlanEntry[]),
    plannedWeek ? getListForWeek(ctx.family.id, plannedWeek.id) : Promise.resolve(null),
  ]);
  const listItems = list ? await getListItems(list.id) : [];
  const toBuy = listItems.filter((i) => !i.already_have && !i.is_checked).length;

  const tonight = plan.find((e) => e.plan_date === today && e.meal_slot === "dinner") ?? plan.find((e) => e.plan_date === today);

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <LiveRefresh familyId={ctx.family.id} tables={["meal_weeks", "shopping_lists"]} />

      <Hero ctx={ctx} today={today} votingWeek={votingWeek} ballot={ballot} tonight={tonight} isParent={isParent} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
        <Card className="flex items-center gap-5">
          {tonight ? (
            <>
              {tonight.recipe_id ? (
                <MealArt recipe={{ title: tonight.title, meal_slots: [tonight.meal_slot] }} className="size-24 lg:size-28" />
              ) : (
                <Dish kind="bowl" className="size-24 lg:size-28" />
              )}
              <div className="flex flex-col gap-1">
                <p className="text-sm text-muted">Tonight&apos;s {SLOT_LABELS[tonight.meal_slot].toLowerCase()}</p>
                {tonight.recipe_id ? (
                  <Link href={`/recipes/${tonight.recipe_id}`} className="font-display text-2xl leading-tight lg:text-[1.75rem]">
                    {tonight.title}
                  </Link>
                ) : (
                  <p className="font-display text-2xl leading-tight lg:text-[1.75rem]">{tonight.title}</p>
                )}
              </div>
            </>
          ) : (
            <>
              <Dish kind="bowl" className="size-24 opacity-60 lg:size-28" />
              <div className="flex flex-col gap-1">
                <p className="text-sm text-muted">Tonight&apos;s dinner</p>
                <p className="font-display text-2xl leading-tight">Not planned yet</p>
              </div>
            </>
          )}
        </Card>

        {isParent ? (
          <Card tone="blush" className="flex flex-col gap-3">
            <div>
              <h2 className="font-display text-2xl leading-tight">Found something good?</h2>
              <p className="text-sm text-ink/80">Paste a link and we&apos;ll read the recipe.</p>
            </div>
            <HomeImportCard />
          </Card>
        ) : (
          <Card tone="blush" className="flex flex-col justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl leading-tight">Our meals</h2>
              <p className="text-sm text-ink/80">See everything your family likes to eat.</p>
            </div>
            <Link href="/recipes" className="font-bold">
              Browse meals →
            </Link>
          </Card>
        )}

        <Card tone="sky" className="flex flex-col justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl leading-tight">Shopping list</h2>
            <p className="text-sm text-ink/80">
              {list
                ? `${toBuy} item${toBuy === 1 ? "" : "s"} left to get for the ${formatWeek(plannedWeek!.week_start).toLowerCase()}.`
                : "It builds itself from the winning meals when voting closes."}
            </p>
          </div>
          <Link href="/list" className="font-bold">
            Open the list →
          </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5 xl:grid-cols-4">
        <ChoresCard ctx={ctx} today={today} />
        <PointsCard ctx={ctx} />
        <RateCard ctx={ctx} today={today} />
        <ComingUpCard ctx={ctx} today={today} />
      </div>

      {plannedWeek && plan.length > 0 && <WeekStrip week={plannedWeek} plan={plan} today={today} />}
    </>
  );
}

function Hero({
  ctx,
  today,
  votingWeek,
  ballot,
  tonight,
  isParent,
}: {
  ctx: FamilyContext;
  today: string;
  votingWeek: MealWeek | undefined;
  ballot: BallotOption[];
  tonight: PlanEntry | undefined;
  isParent: boolean;
}) {
  const voters = new Set(ballot.flatMap((o) => o.voter_member_ids));
  const open = votingWeek ? isVotingOpen(votingWeek) : false;
  const top = [...ballot].filter((o) => !o.vetoed).sort((a, b) => b.vote_count - a.vote_count)[0];

  let headline: string;
  let detail: string;
  let cta: { href: string; label: string } | null = null;
  let dish: DishKind = "tacos";
  let seats = ctx.members.slice(0, 4).map((m) => ({ member: m }));

  if (votingWeek && open) {
    headline = "It’s voting night. Come to the table.";
    const closes = votingWeek.voting_closes_at ? ` The ballot closes at ${timeLabel(votingWeek.voting_closes_at, ctx.family.timezone)}.` : "";
    detail = `${voters.size} of ${ctx.members.length} ${voters.size === 1 ? "has" : "have"} voted.${closes}`;
    cta = { href: "/vote", label: voters.has(ctx.active.id) ? "Change my picks" : "Start voting" };
    if (top) dish = dishFor({ title: top.title, meal_slots: [top.meal_slot] });
    seats = ctx.members.slice(0, 4).map((m) => ({
      member: m,
      caption: voters.has(m.id) ? "Voted" : m.id === ctx.active.id ? "Up next" : "Waiting",
      active: m.id === ctx.active.id,
    }));
  } else if (votingWeek) {
    headline = "The votes are in.";
    detail = isParent ? "Turn everyone’s picks into the week’s plan." : "A parent is planning the week now.";
    if (isParent) cta = { href: `/plan?week=${votingWeek.week_start}`, label: "Plan the week" };
    if (top) dish = dishFor({ title: top.title, meal_slots: [top.meal_slot] });
  } else if (tonight) {
    headline = `Tonight: ${tonight.title}.`;
    detail = "The table has spoken. Here’s what’s cooking.";
    cta = tonight.recipe_id ? { href: `/recipes/${tonight.recipe_id}`, label: "See the recipe" } : null;
    dish = tonight.recipe_id ? dishFor({ title: tonight.title, meal_slots: [tonight.meal_slot] }) : "bowl";
  } else {
    headline = "What’s for dinner this week?";
    detail = isParent
      ? "Put a few favorites on a ballot and let everyone vote."
      : "When a parent opens the weekly vote, you’ll pick meals here.";
    if (isParent) cta = { href: "/plan", label: "Start the ballot" };
  }

  return (
    <section className="relative overflow-hidden rounded-[2rem] bg-table px-6 pt-8 pb-10 text-white lg:flex lg:items-center lg:justify-between lg:gap-10 lg:px-14 lg:py-16">
      <div className="flex max-w-xl flex-col gap-4 lg:gap-6">
        <p className="text-sm text-mint lg:text-base">{longDate(today)}</p>
        <h1 className="font-display text-[2.6rem] leading-[0.98] lg:text-[4.25rem]">{headline}</h1>
        <p className="text-mint lg:text-lg">{detail}</p>
        {cta && (
          <Link href={cta.href} className={`${buttonClass("accent", "lg")} self-start`}>
            {cta.label}
          </Link>
        )}
      </div>
      <div className="mt-10 flex justify-center lg:mt-0 lg:px-24">
        <Plate dish={<Dish kind={dish} className="size-full" />} seats={seats} dark className="size-56 lg:size-72 xl:size-80" />
      </div>
    </section>
  );
}

function WeekStrip({ week, plan, today }: { week: MealWeek; plan: PlanEntry[]; today: string }) {
  const days = weekDays(week.week_start);
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-2xl lg:text-3xl">{week.week_start > today ? "Next week" : "This week"}</h2>
        <span className="text-sm text-muted">{formatWeek(week.week_start)}</span>
      </div>
      <ul className="grid grid-cols-1 gap-2 lg:grid-cols-7 lg:gap-3">
        {days.map((day) => {
          const entries = MEAL_SLOTS.flatMap((slot) => plan.filter((e) => e.plan_date === day && e.meal_slot === slot));
          const dinner = entries.find((e) => e.meal_slot === "dinner") ?? entries[0];
          const isToday = day === today;
          return (
            <li
              key={day}
              className={`flex min-w-0 items-center gap-4 overflow-hidden rounded-3xl p-3 lg:flex-col lg:items-start lg:gap-3 lg:p-4 ${
                isToday ? "bg-sun-soft" : "bg-white"
              }`}
            >
              <span className="w-20 shrink-0 text-sm font-bold lg:w-auto">{isToday ? "Today" : formatDay(day)}</span>
              {dinner ? (
                <span className="flex min-w-0 flex-1 items-center gap-3 lg:w-full lg:flex-col lg:items-start">
                  {dinner.recipe_id ? (
                    <MealArt recipe={{ title: dinner.title, meal_slots: [dinner.meal_slot] }} className="size-12 lg:size-16" />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded-full bg-open text-xs lg:size-16">🍴</span>
                  )}
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold leading-tight">{dinner.title}</span>
                    {entries.length > 1 && (
                      <span className="text-xs text-muted">
                        +{entries.length - 1} more meal{entries.length > 2 ? "s" : ""}
                      </span>
                    )}
                  </span>
                </span>
              ) : (
                <span className="text-sm text-muted">Open</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
