"use client";

import { useRef, useState, useTransition, type PointerEvent } from "react";
import Link from "next/link";
import { Avatar, Dish, Icon, MealArt, dishFor } from "@/components/art";
import { Plate } from "@/components/plate";
import { buttonClass } from "@/components/ui";
import type { BallotOption } from "@/lib/data/weeks";
import type { Member } from "@/lib/dal";
import { SLOT_LABELS } from "@/lib/meals";
import { toggleVote } from "./actions";

type Props = {
  weekId: string;
  options: BallotOption[];
  members: Member[];
  active: Member;
};

function joinNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

// One dish at a time: "Yum!" votes for it, "Not now" skips (or takes a vote back)
export function VoteDeck({ weekId, options, members, active }: Props) {
  const memberById = new Map(members.map((m) => [m.id, m]));
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(options.map((o) => [o.option_id, o.voter_member_ids.includes(active.id)])),
  );
  const [decided, setDecided] = useState<Set<string>>(
    () => new Set(options.filter((o) => o.voter_member_ids.includes(active.id)).map((o) => o.option_id)),
  );
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const dragStart = useRef<number | null>(null);
  const [dragX, setDragX] = useState(0);

  const done = index >= options.length;
  const option = options[Math.min(index, options.length - 1)];

  function decide(pick: boolean) {
    if (done || option.vetoed) return;
    const was = picks[option.option_id];
    setPicks((p) => ({ ...p, [option.option_id]: pick }));
    setDecided((d) => new Set(d).add(option.option_id));
    setIndex((i) => i + 1);
    setError(null);
    if (was === pick) return;
    startTransition(async () => {
      const formData = new FormData();
      formData.set("weekId", weekId);
      formData.set("recipeId", option.recipe_id);
      formData.set("slot", option.meal_slot);
      formData.set("pick", pick ? "1" : "0");
      const result = await toggleVote(formData);
      if (result.error) {
        setError(result.error);
        setPicks((p) => ({ ...p, [option.option_id]: was }));
      }
    });
  }

  // Swipe right for yum, left for not now
  function onPointerDown(e: PointerEvent) {
    dragStart.current = e.clientX;
  }
  function onPointerMove(e: PointerEvent) {
    if (dragStart.current !== null) setDragX(e.clientX - dragStart.current);
  }
  function onPointerUp() {
    if (Math.abs(dragX) > 90) decide(dragX > 0);
    dragStart.current = null;
    setDragX(0);
  }

  const yumCount = options.filter((o) => picks[o.option_id]).length;

  return (
    <div className="flex min-h-dvh flex-col bg-pink pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1rem)]">
      {/* Top bar: close, progress, who's voting */}
      <header className="flex items-center gap-3 px-4 lg:gap-5 lg:px-14 lg:pt-6">
        <Link href="/" aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white lg:size-14">
          <Icon name="close" className="size-5" />
        </Link>
        <span className="shrink-0 text-sm font-bold lg:text-lg">
          {done ? "All done" : SLOT_LABELS[option.meal_slot]} · {decided.size} of {options.length}
          <span className="hidden sm:inline"> voted</span>
        </span>
        <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white">
          <span
            className="block h-full rounded-full bg-table transition-all"
            style={{ width: `${Math.max(4, (decided.size / Math.max(1, options.length)) * 100)}%` }}
          />
        </span>
        <span className="hidden font-bold lg:inline">{active.display_name}</span>
        <Avatar member={active} className="size-11 ring-4 ring-white lg:size-14" />
      </header>

      {error && (
        <p role="alert" className="mx-auto mt-3 rounded-full bg-white px-4 py-2 text-sm font-medium text-[#9b1c35]">
          {error}
        </p>
      )}

      {done ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
          <h1 className="font-display text-5xl lg:text-7xl">All done, {active.display_name}!</h1>
          <p className="max-w-md text-lg">
            {yumCount === 0
              ? "You didn't pick anything this time. You can go back and change your mind."
              : `You said yum to ${yumCount} meal${yumCount === 1 ? "" : "s"}. The most votes win.`}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {options
              .filter((o) => picks[o.option_id])
              .map((o) => (
                <span key={o.option_id} className="flex items-center gap-2 rounded-full bg-white py-1.5 pr-4 pl-1.5 font-semibold">
                  <MealArt recipe={{ title: o.title, meal_slots: [o.meal_slot], photoUrl: o.photoUrl }} className="size-9" />
                  {o.title}
                </span>
              ))}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/who" className={buttonClass("primary", "lg")}>
              Pass it on
            </Link>
            <button type="button" onClick={() => setIndex(0)} className={buttonClass("secondary", "lg")}>
              Go through again
            </button>
          </div>
        </div>
      ) : (
        <div
          className="flex flex-1 touch-pan-y flex-col items-center justify-center gap-4 px-4 py-6 select-none lg:gap-6"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="text-center">
            <h1 className="font-display text-5xl leading-none lg:text-7xl">{option.title}</h1>
            <p className="mt-2 text-ink/80 lg:text-lg">
              {SLOT_LABELS[option.meal_slot]}
              {option.tags.length > 0 && ` · ${option.tags.slice(0, 2).join(" · ")}`}
            </p>
          </div>

          <div className="flex w-full max-w-5xl items-center justify-center gap-6 lg:justify-between">
            <button
              type="button"
              onClick={() => decide(false)}
              disabled={option.vetoed}
              className="hidden size-44 shrink-0 items-center justify-center rounded-full bg-white font-display text-3xl transition hover:scale-105 active:scale-95 lg:flex"
            >
              Not now
            </button>
            <div
              style={{ transform: `translateX(${dragX}px) rotate(${dragX / 25}deg)` }}
              className={dragX === 0 ? "transition-transform" : ""}
            >
              <Plate
                dish={
                  option.photoUrl ? (
                    <MealArt recipe={{ title: option.title, photoUrl: option.photoUrl }} className="size-full" />
                  ) : (
                    <Dish kind={dishFor({ title: option.title, meal_slots: [option.meal_slot] })} className="size-full" />
                  )
                }
                seats={option.voter_member_ids
                  .map((id) => memberById.get(id))
                  .filter((m): m is Member => Boolean(m) && m!.id !== active.id)
                  .map((m) => ({ member: m }))}
                className="size-64 sm:size-80 lg:size-[22rem]"
              />
            </div>
            <button
              type="button"
              onClick={() => decide(true)}
              disabled={option.vetoed}
              className={`hidden size-44 shrink-0 items-center justify-center rounded-full font-display text-4xl text-white transition hover:scale-105 active:scale-95 lg:flex ${
                picks[option.option_id] ? "bg-table-dark ring-8 ring-white" : "bg-table"
              }`}
            >
              {picks[option.option_id] ? "Yum! ✓" : "Yum!"}
            </button>
          </div>

          <p className="min-h-6 text-center text-ink/80">
            {option.vetoed
              ? `Off the menu${option.veto_reason ? `: ${option.veto_reason}` : ""}`
              : (() => {
                  const others = option.voter_member_ids
                    .filter((id) => id !== active.id)
                    .map((id) => memberById.get(id)?.display_name)
                    .filter((n): n is string => Boolean(n));
                  return others.length ? `${joinNames(others)} said yum` : "Nobody's picked this yet";
                })()}
          </p>

          {/* Phone buttons */}
          <div className="flex w-full max-w-sm gap-3 lg:hidden">
            <button
              type="button"
              onClick={() => (option.vetoed ? setIndex((i) => i + 1) : decide(false))}
              className="flex-1 rounded-full bg-white py-5 font-display text-2xl active:scale-95"
            >
              {option.vetoed ? "Skip" : "Not now"}
            </button>
            {!option.vetoed && (
              <button
                type="button"
                onClick={() => decide(true)}
                className={`flex-1 rounded-full py-5 font-display text-2xl text-white active:scale-95 ${
                  picks[option.option_id] ? "bg-table-dark" : "bg-table"
                }`}
              >
                {picks[option.option_id] ? "Yum! ✓" : "Yum!"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Every option on the ballot */}
      <nav aria-label="Ballot" className="px-4 lg:px-14">
        <ul className="no-scrollbar mx-auto flex max-w-5xl gap-2 overflow-x-auto rounded-[1.75rem] bg-white/60 p-2">
          {options.map((o, i) => (
            <li key={o.option_id}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-current={i === index ? "step" : undefined}
                className={`relative flex w-24 flex-col items-center gap-1 rounded-2xl px-2 py-2 text-xs font-semibold lg:w-28 ${
                  i === index ? "bg-white shadow-sm" : ""
                } ${o.vetoed ? "opacity-40" : ""}`}
              >
                <MealArt recipe={{ title: o.title, meal_slots: [o.meal_slot], photoUrl: o.photoUrl }} className="size-11 lg:size-12" />
                {i === index ? "Voting now" : SLOT_LABELS[o.meal_slot]}
                {picks[o.option_id] && (
                  <span className="absolute top-1 right-2 flex size-5 items-center justify-center rounded-full bg-table text-[10px] text-white">
                    ♥
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
