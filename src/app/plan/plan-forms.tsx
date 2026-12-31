"use client";

import { useActionState, useState } from "react";
import { Avatar, MealArt } from "@/components/art";
import { FormMessage, SubmitButton } from "@/components/form";
import { SLOT_LABELS, type MealSlot } from "@/lib/meals";
import { formatDay } from "@/lib/weeks";
import { saveOptions, savePlan } from "./actions";

type LibraryRecipe = { id: string; title: string; meal_slots: MealSlot[]; photoUrl: string | null };

// Tap meals to put them on the ballot
export function BallotBuilder({
  weekId,
  slots,
  recipes,
  selected,
  voteCounts,
}: {
  weekId: string;
  slots: MealSlot[];
  recipes: LibraryRecipe[];
  // "slot:recipeId" keys currently on the ballot
  selected: string[];
  voteCounts: Record<string, number>;
}) {
  const [state, action] = useActionState(saveOptions, undefined);
  const chosen = new Set(selected);

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="weekId" value={weekId} />
      {slots.map((slot) => {
        const forSlot = recipes.filter((r) => r.meal_slots.includes(slot));
        return (
          <fieldset key={slot} className="flex flex-col gap-3">
            <legend className="mb-3 font-display text-xl">{SLOT_LABELS[slot]}</legend>
            {forSlot.length === 0 ? (
              <p className="text-sm text-muted">No {SLOT_LABELS[slot].toLowerCase()} meals in your library yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {forSlot.map((recipe) => {
                  const key = `${slot}:${recipe.id}`;
                  const votes = voteCounts[key] ?? 0;
                  return (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center gap-3 rounded-2xl bg-field p-2 pr-3 transition has-[:checked]:bg-pistachio has-[:checked]:ring-2 has-[:checked]:ring-table"
                    >
                      <input type="checkbox" name="option" value={key} defaultChecked={chosen.has(key)} className="sr-only" />
                      <MealArt recipe={recipe} className="size-11" />
                      <span className="min-w-0 text-sm font-semibold leading-tight">
                        {recipe.title}
                        {votes > 0 && <span className="block text-xs font-normal text-muted">{votes} vote{votes === 1 ? "" : "s"}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        );
      })}
      <p className="text-xs text-muted">Removing a meal that already has votes clears those votes.</p>
      <FormMessage state={state} />
      <SubmitButton variant="secondary" pendingText="Saving…" className="self-start">
        Save the ballot
      </SubmitButton>
    </form>
  );
}

export type GridChoice = { value: string; label: string; title: string; voters?: string[] };
type Member = { id: string; avatar_url: string | null; display_name: string };

// The decided week. Each cell is a card; tapping it opens a native picker.
export function PlanGrid({
  weekId,
  days,
  slots,
  defaults,
  choices,
  ties,
  members,
}: {
  weekId: string;
  days: string[];
  slots: MealSlot[];
  // `${date}:${slot}` -> cell value
  defaults: Record<string, string>;
  // Per slot: ballot picks (with votes) then other library recipes
  choices: Record<MealSlot, { voted: GridChoice[]; other: GridChoice[] }>;
  ties: { slot: MealSlot; vote_count: number; titles: string[] }[];
  members: Member[];
}) {
  const [state, action] = useActionState(savePlan, undefined);
  const [cells, setCells] = useState(defaults);
  const memberById = new Map(members.map((m) => [m.id, m]));

  const find = (slot: MealSlot, value: string) =>
    [...choices[slot].voted, ...choices[slot].other].find((c) => c.value === value);

  const cell = (day: string, slot: MealSlot) => {
    const key = `${day}:${slot}`;
    const value = cells[key] ?? "";
    const choice = value.startsWith("recipe:") ? find(slot, value) : null;
    const label = value.startsWith("label:") ? value.slice(6) : null;
    return (
      <label
        key={key}
        className={`relative flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl p-3 text-center transition hover:ring-2 hover:ring-table/30 ${
          value ? "bg-white" : "bg-open"
        }`}
      >
        <span className="sr-only">
          {formatDay(day, "long")} {SLOT_LABELS[slot]}
        </span>
        {choice ? (
          <>
            <MealArt recipe={{ title: choice.title, meal_slots: [slot] }} className="size-14 lg:size-16" />
            <span className="text-sm font-semibold leading-tight">{choice.title}</span>
            {choice.voters && choice.voters.length > 0 && (
              <span className="flex -space-x-1.5">
                {choice.voters.slice(0, 4).map((id) => {
                  const m = memberById.get(id);
                  return m ? <Avatar key={id} member={m} className="size-6 ring-2 ring-white" label={false} /> : null;
                })}
              </span>
            )}
          </>
        ) : label ? (
          <span className="font-semibold">{label}</span>
        ) : (
          <span className="text-sm text-muted">Open</span>
        )}
        {/* The whole card is the picker */}
        <select
          name={`cell:${key}`}
          value={value}
          onChange={(e) => setCells((c) => ({ ...c, [key]: e.target.value }))}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          <option value="">Not planned</option>
          {choices[slot].voted.length > 0 && (
            <optgroup label="From the vote">
              {choices[slot].voted.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          )}
          {choices[slot].other.length > 0 && (
            <optgroup label="Other meals">
              {choices[slot].other.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Other">
            <option value="label:Leftovers">Leftovers</option>
            <option value="label:Eating out">Eating out</option>
          </optgroup>
        </select>
      </label>
    );
  };

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="weekId" value={weekId} />

      {ties.map((tie) => (
        <p key={tie.slot} className="rounded-[1.75rem] bg-sun px-6 py-4 lg:text-lg">
          <strong>{SLOT_LABELS[tie.slot]} is a tie</strong> at {tie.vote_count} vote{tie.vote_count === 1 ? "" : "s"}:{" "}
          {tie.titles.join(", ")}. You get the last word: tap a day to choose.
        </p>
      ))}

      {/* Desktop: the week as a grid */}
      <div className="hidden overflow-x-auto lg:block">
        <div className="grid min-w-[56rem] gap-3" style={{ gridTemplateColumns: `7rem repeat(${days.length}, minmax(0, 1fr))` }}>
          <span />
          {days.map((day) => (
            <span key={day} className="px-1 font-semibold">
              {formatDay(day)}
            </span>
          ))}
          {slots.map((slot) => (
            <div key={slot} className="contents">
              <span className="self-center font-display text-xl">{SLOT_LABELS[slot]}</span>
              {days.map((day) => cell(day, slot))}
            </div>
          ))}
        </div>
      </div>

      {/* Phones: one card per day */}
      <ul className="flex flex-col gap-3 lg:hidden">
        {days.map((day) => (
          <li key={day} className="rounded-[1.75rem] bg-white/60 p-3">
            <p className="mb-2 px-1 font-display text-lg">{formatDay(day, "long")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {slots.map((slot) => (
                <div key={slot} className="flex flex-col gap-1">
                  <span className="px-1 text-xs font-semibold text-muted">{SLOT_LABELS[slot]}</span>
                  {cell(day, slot)}
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <FormMessage state={state} />
      <SubmitButton size="lg" pendingText="Saving…" className="self-stretch lg:self-end">
        Save the week&apos;s plan
      </SubmitButton>
    </form>
  );
}
