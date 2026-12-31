"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/art";
import { Field, FormMessage, INPUT_CLASS, SubmitButton, TEXTAREA_CLASS } from "@/components/form";
import { buttonClass } from "@/components/ui";
import { EVENT_TYPE_LABELS, EVENT_TYPES } from "@/lib/calendar";
import type { Member } from "@/lib/dal";
import { createEvent } from "../actions";

export type CopyTarget = { id: string; name: string; account: string; color: string | null };

const PANEL = "flex flex-col gap-5 rounded-[1.75rem] bg-white p-5 lg:p-7";

export function EventForm({
  members,
  today,
  calendars,
  needsReconnect,
}: {
  members: Member[];
  today: string;
  calendars: CopyTarget[];
  // Connected accounts that can't take new events until they reconnect
  needsReconnect: string[];
}) {
  const [state, action] = useActionState(createEvent, undefined);
  const [allDay, setAllDay] = useState(false);
  const [date, setDate] = useState(today);

  return (
    <form action={action} className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_22rem]">
      <div className={PANEL}>
        <Field label="What's happening?" name="title" placeholder="Emma's dentist appointment" maxLength={200} required />

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          {allDay ? (
            <Field label="Last day (optional)" name="end_date" type="date" min={date} />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Starts" name="start_time" type="time" required />
              <Field label="Ends" name="end_time" type="time" />
            </div>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            name="all_day"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
            className="size-4 accent-[var(--color-table)]"
          />
          All day
        </label>

        <Field label="Where" name="location" placeholder="Smile Dental, 123 Main St" maxLength={300} />
        <label className="flex flex-col gap-2 text-sm font-semibold">
          Notes
          <textarea name="description" rows={3} maxLength={1000} placeholder="Bring the insurance card" className={TEXTAREA_CLASS} />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Who it&apos;s for</legend>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <label key={m.id} className="cursor-pointer">
                <input type="checkbox" name="member_ids" value={m.id} className="peer sr-only" />
                <span className="flex items-center gap-1.5 rounded-full bg-field py-1 pr-3 pl-1 text-sm font-medium peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-table">
                  <Avatar member={m} className="size-7" label={false} />
                  {m.display_name}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Kind
            <select name="event_type" defaultValue="other" className={INPUT_CLASS}>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold">
            <input type="checkbox" name="parents_only" className="size-4 accent-[var(--color-table)]" />
            Only parents can see this
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div className={PANEL}>
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Also add it to</span>
            <span className="text-xs text-muted">Your own calendars. It&apos;s always on the family calendar.</span>
          </div>
          {calendars.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {calendars.map((c) => (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-field px-3 py-2.5">
                    <input type="checkbox" name="copy_to" value={c.id} className="size-4 accent-[var(--color-table)]" />
                    <span className="size-3 shrink-0 rounded-full" style={{ background: c.color ?? "var(--color-table)" }} aria-hidden />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-semibold">{c.name}</span>
                      <span className="truncate text-xs text-muted">{c.account}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            needsReconnect.length === 0 && (
              <p className="text-sm text-muted">
                <Link href="/family#connected-accounts" className="font-bold text-table underline">
                  Connect Google or Outlook
                </Link>{" "}
                to add events to your own calendar too.
              </p>
            )
          )}
          {needsReconnect.length > 0 && (
            <p className="text-sm">
              {needsReconnect.join(", ")} can&apos;t take new events yet.{" "}
              <Link href="/family#connected-accounts" className="font-bold text-table underline">
                Reconnect in Family settings
              </Link>{" "}
              to allow it.
            </p>
          )}
        </div>

        <FormMessage state={state} />
        <div className="flex gap-2">
          <SubmitButton pendingText="Adding…" size="lg" className="flex-1">
            Add event
          </SubmitButton>
          <Link href="/calendar" className={buttonClass("ghost", "lg")}>
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}
