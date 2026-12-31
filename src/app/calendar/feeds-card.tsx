"use client";

import { useActionState } from "react";
import { Avatar } from "@/components/art";
import { Field, FormMessage, INPUT_CLASS, SubmitButton } from "@/components/form";
import { EVENT_TYPE_LABELS, EVENT_TYPES } from "@/lib/calendar";
import type { Member } from "@/lib/dal";
import { addCalendarFeed, removeCalendarFeed, syncCalendarFeed } from "./feed-actions";

export type FeedView = { id: string; name: string; memberIds: string[]; status: string; error: string | null };

// Team and school calendars (iCal links) on the family calendar
export function FeedsCard({ feeds, members }: { feeds: FeedView[]; members: Member[] }) {
  const [state, action] = useActionState(addCalendarFeed, undefined);
  const byId = new Map(members.map((m) => [m.id, m]));

  return (
    <div className="flex flex-col gap-3 rounded-[1.75rem] bg-white p-5">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-xl">Team & school calendars</h3>
        <p className="text-sm text-muted">
          Add a calendar link from TeamReach, TeamSnap, GameChanger, a school or a club. Look for &ldquo;Subscribe&rdquo;,
          &ldquo;iCal&rdquo; or &ldquo;Export calendar&rdquo;.
        </p>
      </div>

      {feeds.length > 0 && (
        <ul className="flex flex-col gap-2">
          {feeds.map((f) => (
            <li key={f.id} className="flex flex-col gap-1 rounded-2xl bg-field px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span>
                <span className="flex -space-x-1.5">
                  {f.memberIds.map((id) => {
                    const m = byId.get(id);
                    return m ? <Avatar key={id} member={m} className="size-6 ring-2 ring-field" label={false} /> : null;
                  })}
                </span>
              </div>
              <span className={`text-xs ${f.error ? "text-[#9b1c35]" : "text-muted"}`}>{f.error ?? f.status}</span>
              <div className="flex gap-3 text-sm">
                <form action={syncCalendarFeed}>
                  <input type="hidden" name="id" value={f.id} />
                  <button type="submit" className="font-bold text-table">
                    Sync now
                  </button>
                </form>
                <form
                  action={removeCalendarFeed}
                  onSubmit={(e) => {
                    if (!confirm(`Remove ${f.name} and its events from the family calendar?`)) e.preventDefault();
                  }}
                >
                  <input type="hidden" name="id" value={f.id} />
                  <button type="submit" className="font-bold text-[#9b1c35]">
                    Remove
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <details open={feeds.length === 0}>
        <summary className="cursor-pointer text-sm font-bold">Add a calendar</summary>
        <form key={state?.message} action={action} className="mt-3 flex flex-col gap-3">
          <Field label="Calendar link" name="url" type="url" inputMode="url" placeholder="https://… or webcal://…" required />
          <Field label="Name (optional)" name="name" placeholder="Emma's soccer" maxLength={80} />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">Who it&apos;s for</legend>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <label key={m.id} className="cursor-pointer">
                  <input type="checkbox" name="member_ids" value={m.id} className="peer sr-only" />
                  <span className="flex items-center gap-1.5 rounded-full bg-field py-1 pr-3 pl-1 text-sm font-medium peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-table">
                    <Avatar member={m} className="size-6" label={false} />
                    {m.display_name}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Kind of events
            <select name="event_type" defaultValue="sports" className={INPUT_CLASS}>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <FormMessage state={state} />
          <SubmitButton pendingText="Checking the link…">Add calendar</SubmitButton>
        </form>
      </details>
    </div>
  );
}
