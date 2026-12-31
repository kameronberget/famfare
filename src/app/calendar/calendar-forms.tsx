"use client";

import { useActionState, useState } from "react";
import { Avatar } from "@/components/art";
import { FormMessage, INPUT_CLASS, SubmitButton } from "@/components/form";
import { buttonClass } from "@/components/ui";
import type { Member } from "@/lib/dal";
import { acceptSuggestion, dismissSuggestion, manageFeed, scanMyEmail } from "./actions";

export function ScanEmailButton() {
  const [state, action] = useActionState(scanMyEmail, undefined);
  return (
    <form action={action} className="flex flex-col items-start gap-2 lg:items-end">
      <SubmitButton variant="secondary" pendingText="Reading your email…">
        Check my email
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export type SuggestionView = {
  id: string;
  title: string;
  when: string;
  location: string | null;
  description: string | null;
  memberIds: string[];
  source: string;
};

export function SuggestionCard({ suggestion, members }: { suggestion: SuggestionView; members: Member[] }) {
  const [state, action] = useActionState(acceptSuggestion, undefined);
  return (
    <li className="flex flex-col gap-3 rounded-[1.5rem] bg-white p-4">
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={suggestion.id} />
        <input
          name="title"
          defaultValue={suggestion.title}
          aria-label="Event name"
          maxLength={200}
          required
          className={`${INPUT_CLASS} font-semibold`}
        />
        <div className="flex flex-col gap-0.5 px-1 text-sm">
          <span className="font-semibold">{suggestion.when}</span>
          {suggestion.location && <span className="text-muted">{suggestion.location}</span>}
          {suggestion.description && <span className="text-muted">{suggestion.description}</span>}
        </div>

        <fieldset className="flex flex-col gap-2 px-1">
          <legend className="mb-1 text-xs font-semibold text-muted">Who it&apos;s for</legend>
          <div className="flex flex-wrap gap-2">
            {members.map((m) => (
              <label key={m.id} className="cursor-pointer">
                <input
                  type="checkbox"
                  name="member_ids"
                  value={m.id}
                  defaultChecked={suggestion.memberIds.includes(m.id)}
                  className="peer sr-only"
                />
                <span className="flex items-center gap-1.5 rounded-full bg-field py-1 pr-3 pl-1 text-sm font-medium peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-table">
                  <Avatar member={m} className="size-6" label={false} />
                  {m.display_name}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex items-center gap-2 px-1 text-sm">
          <input type="checkbox" name="parents_only" className="size-4 accent-[var(--color-table)]" />
          Only parents can see this
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton pendingText="Adding…">Add to calendar</SubmitButton>
          <button type="submit" formAction={dismissSuggestion} formNoValidate className={buttonClass("ghost")}>
            Not this one
          </button>
        </div>
        <FormMessage state={state} />
      </form>
      <p className="truncate px-1 text-xs text-muted" title={suggestion.source}>
        {suggestion.source}
      </p>
    </li>
  );
}

// The family's private .ics link for Skylight and other calendar apps. Only a
// hash is stored, so the link is shown once, right after it's made.
export function FeedLinkCard({ status: savedStatus }: { status: string | null }) {
  const [state, action] = useActionState(manageFeed, undefined);
  const [copied, setCopied] = useState(false);
  const status = state?.off ? null : savedStatus;
  return (
    <div className="flex flex-col gap-3 rounded-[1.75rem] bg-white p-5">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-xl">Show it in other apps</h3>
        <p className="text-sm text-muted">
          Subscribe from Skylight, Apple Calendar, Google Calendar or Outlook with a private link. Parents-only events stay
          out of it.
        </p>
      </div>

      {state?.off && <p className="text-sm">The link is off. Apps using it will stop updating.</p>}
      {state?.url ? (
        <div className="flex flex-col gap-2">
          <input
            readOnly
            value={state.url}
            aria-label="Calendar feed link"
            onFocus={(e) => e.currentTarget.select()}
            className={`${INPUT_CLASS} text-sm`}
          />
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(state.url!);
              setCopied(true);
            }}
            className={buttonClass("primary", "sm")}
          >
            {copied ? "Copied" : "Copy link"}
          </button>
          <p className="text-xs text-muted">
            Save it now: for privacy we can&apos;t show it again. Anyone with the link can see the family calendar.
          </p>
        </div>
      ) : (
        status && <p className="text-sm">{status}</p>
      )}

      <form action={action}>
        <input type="hidden" name="intent" value="create" />
        <SubmitButton variant="secondary" pendingText="Making a link…" className="w-full">
          {status || state?.url ? "Make a new link" : "Make a link"}
        </SubmitButton>
      </form>
      {(status || state?.url) && (
        <>
          <p className="text-xs text-muted">A new link stops the old one working.</p>
          <form action={action}>
            <input type="hidden" name="intent" value="off" />
            <button type="submit" className="text-sm font-bold text-[#9b1c35]">
              Turn off the link
            </button>
          </form>
        </>
      )}
      <FormMessage state={state?.error ? { error: state.error } : undefined} />
    </div>
  );
}
