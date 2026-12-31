// Turns what the model found in an email into a suggestion row: real
// timestamps in the family's timezone, member ids for the names it matched,
// and nothing for events that are malformed or already over.

import { eventTiming, type EventTiming, type EventType } from "@/lib/calendar";
import type { ExtractedEvent } from "./extract";

export type FamilyMemberName = { id: string; display_name: string };

export type SuggestionDraft = EventTiming & {
  title: string;
  description: string | null;
  location: string | null;
  member_ids: string[];
  event_type: EventType;
};

function clean(value: string | null, max: number) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

// "Emma" matches "Emma", "emma" or "Emma Olson"; a display name "Emma O." matches "Emma"
export function matchMembers(names: string[], members: FamilyMemberName[]) {
  const first = (s: string) => s.trim().toLowerCase().split(/\s+/)[0] ?? "";
  const ids = new Set<string>();
  for (const name of names) {
    const wanted = first(name);
    if (!wanted) continue;
    const member = members.find((m) => first(m.display_name) === wanted);
    if (member) ids.add(member.id);
  }
  return [...ids];
}

export function suggestionFromEvent(
  event: ExtractedEvent,
  ctx: { timezone: string; members: FamilyMemberName[]; now?: Date },
): SuggestionDraft | null {
  const title = clean(event.title, 200);
  if (!title) return null;
  const timing = eventTiming(event, ctx.timezone);
  if (!timing) return null;

  // Already over: an all-day or ranged event whose end passed, or a timed one that started
  const now = (ctx.now ?? new Date()).getTime();
  const over = timing.ends_at ? Date.parse(timing.ends_at) <= now : Date.parse(timing.starts_at) < now;
  if (over) return null;

  return {
    ...timing,
    title,
    description: clean(event.description, 1000),
    location: clean(event.location, 300),
    member_ids: matchMembers(event.for_members, ctx.members),
    event_type: event.event_type,
  };
}

// Same event, same start: what de-duplicates suggestions across emails and parents
export function eventKey(event: { title: string; starts_at: string }) {
  return `${event.title.trim().toLowerCase()}|${new Date(event.starts_at).toISOString()}`;
}
