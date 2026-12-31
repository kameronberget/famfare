import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Avatar, Dish } from "@/components/art";
import { LiveRefresh } from "@/components/live-refresh";
import { buttonClass, Card } from "@/components/ui";
import { requireFamily } from "@/lib/dal";
import { getBallot, getUpcomingWeeks, isVotingOpen } from "@/lib/data/weeks";
import { MEAL_SLOTS } from "@/lib/meals";
import { familyWeeks, formatWeek } from "@/lib/weeks";
import { VoteDeck } from "./vote-deck";

export const metadata: Metadata = { title: "Vote · Famfare" };

export default function VotePage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-pink" />}>
      <Vote />
    </Suspense>
  );
}

async function Vote() {
  const ctx = await requireFamily();
  const { thisWeek } = familyWeeks(ctx.family);
  const weeks = await getUpcomingWeeks(ctx.family.id, thisWeek);
  const week = weeks.find((w) => w.status === "voting");
  const isParent = ctx.active.role === "parent";

  if (week && isVotingOpen(week)) {
    const options = await getBallot(week.id);
    // Breakfast, then lunch, dinner, snack, in ballot order
    const ordered = MEAL_SLOTS.flatMap((slot) => options.filter((o) => o.meal_slot === slot));
    if (ordered.length > 0) {
      return (
        <>
          <LiveRefresh familyId={ctx.family.id} tables={["meal_weeks"]} />
          <VoteDeck weekId={week.id} options={ordered} members={ctx.members} active={ctx.active} />
        </>
      );
    }
  }

  // Nothing to vote on right now
  const options = week ? await getBallot(week.id) : [];
  const voted = new Set(options.flatMap((o) => o.voter_member_ids));

  return (
    <AppPage width="narrow">
      <FamilyChrome ctx={ctx} />
      <LiveRefresh familyId={ctx.family.id} tables={["meal_weeks"]} />
      <PageHeader title={week ? "Voting is closed" : "No vote open right now"} subtitle={week ? formatWeek(week.week_start) : undefined} />
      <Card className="flex flex-col items-center gap-5 py-10 text-center">
        <Dish kind="tacos" className="size-32" />
        <p className="max-w-md text-lg text-muted">
          {week
            ? isParent
              ? "Everyone's votes are in. Turn them into the week's plan."
              : "A parent is planning the week from everyone's votes."
            : isParent
              ? "Pick a few meals for next week and open the vote."
              : "When a parent opens next week's vote, it'll show up here."}
        </p>
        {week && (
          <ul className="flex flex-wrap justify-center gap-2">
            {ctx.members.map((m) => (
              <li key={m.id} className={`flex items-center gap-2 rounded-full py-1 pr-4 pl-1 text-sm font-semibold ${voted.has(m.id) ? "bg-pistachio" : "bg-field"}`}>
                <Avatar member={m} className="size-8" label={false} />
                {m.display_name}
                {voted.has(m.id) ? " ✓" : ""}
              </li>
            ))}
          </ul>
        )}
        {isParent && (
          <Link href={week ? `/plan?week=${week.week_start}` : "/plan"} className={buttonClass("primary", "lg")}>
            {week ? "Plan the week" : "Set up the ballot"}
          </Link>
        )}
      </Card>
    </AppPage>
  );
}
