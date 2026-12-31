"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/art";
import { Field, FormMessage, SubmitButton, TEXTAREA_CLASS } from "@/components/form";
import { buttonClass, chipClass } from "@/components/ui";
import { DAY_LETTERS, DAY_NAMES } from "@/lib/chores";
import type { Member } from "@/lib/dal";
import { saveChore } from "./actions";

export type ChoreFormValues = {
  id?: string;
  title: string;
  notes: string;
  points: number;
  kind: "assigned" | "pool";
  poolDays: number[];
  // Kid id -> their days
  schedule: Record<string, number[]>;
};

const PANEL = "flex flex-col gap-5 rounded-[1.75rem] bg-white p-5 lg:p-7";

// S M T W T F S toggles posting "days:<key>" = 0..6
function DayPicker({ name, defaultDays, label }: { name: string; defaultDays: number[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1">
      {DAY_LETTERS.map((letter, day) => (
        <label key={day} className="cursor-pointer" title={DAY_NAMES[day]}>
          <input type="checkbox" name={name} value={day} defaultChecked={defaultDays.includes(day)} className="peer sr-only" />
          <span className="flex size-10 items-center justify-center rounded-full bg-field text-sm font-bold peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-table">
            <span aria-hidden>{letter}</span>
            <span className="sr-only">{DAY_NAMES[day]}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

export function ChoreForm({ kids, values }: { kids: Member[]; values: ChoreFormValues }) {
  const [state, action] = useActionState(saveChore, undefined);
  const [kind, setKind] = useState(values.kind);

  return (
    <form action={action} className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_22rem]">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="kind" value={kind} />

      <div className={PANEL}>
        <Field label="Chore" name="title" defaultValue={values.title} placeholder="Feed the animals" maxLength={80} required />
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Notes (optional)
          <textarea
            name="notes"
            rows={2}
            maxLength={300}
            defaultValue={values.notes}
            placeholder="Dog gets one scoop, cat gets half a can"
            className={TEXTAREA_CLASS}
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Who does it?</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setKind("assigned")} className={chipClass(kind === "assigned")}>
              Certain kids, on set days
            </button>
            <button type="button" onClick={() => setKind("pool")} className={chipClass(kind === "pool")}>
              Any kid (extra points)
            </button>
          </div>
        </div>

        {kind === "assigned" ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">Pick each kid&apos;s days. Leave a kid&apos;s days empty to skip them.</p>
            {kids.map((kid) => (
              <div key={kid.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-canvas p-3">
                <span className="flex w-32 items-center gap-2 font-semibold">
                  <Avatar member={kid} className="size-8" label={false} />
                  {kid.display_name}
                </span>
                <DayPicker name={`days:${kid.id}`} defaultDays={values.schedule[kid.id] ?? []} label={`${kid.display_name}'s days`} />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted">The first kid to do it each open day earns the points.</p>
            <DayPicker name="days:pool" defaultDays={values.poolDays} label="Days it's open" />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-5">
        <div className={PANEL}>
          <Field
            label="Points"
            name="points"
            type="number"
            min={1}
            max={100}
            defaultValue={values.points}
            required
            hint="Earned when it's marked done. Cooking a meal is worth 20."
          />
        </div>
        <FormMessage state={state} />
        <div className="flex gap-2">
          <SubmitButton pendingText="Saving…" size="lg" className="flex-1">
            {values.id ? "Save chore" : "Add chore"}
          </SubmitButton>
          <Link href="/chores" className={buttonClass("ghost", "lg")}>
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}
