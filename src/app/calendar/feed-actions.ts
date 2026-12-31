"use server";

import { createHash } from "node:crypto";
import { refresh } from "next/cache";
import type { FormState } from "@/components/form";
import { EVENT_TYPES, type EventType } from "@/lib/calendar";
import { normalizeFeedUrl, parseIcsFeed } from "@/lib/calendar-sync/ics";
import { syncSource } from "@/lib/calendar-sync/sync";
import { requireParentMode } from "@/lib/dal";
import { fetchPublicCalendar, PageFetchError } from "@/lib/public-fetch";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Adds a team or school calendar feed (an iCal link, e.g. from TeamReach) to
// the family calendar. Checks the link works before saving it.
export async function addCalendarFeed(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const url = normalizeFeedUrl(String(formData.get("url") ?? ""));
  if (!url) return { error: "Paste the calendar's link (it often ends in .ics or says iCal)." };
  const type = String(formData.get("event_type") ?? "sports");
  const eventType: EventType = (EVENT_TYPES as readonly string[]).includes(type) ? (type as EventType) : "other";
  const memberIds = formData
    .getAll("member_ids")
    .map(String)
    .filter((id) => ctx.members.some((m) => m.id === id));

  let feedName: string | null;
  try {
    const now = Date.now();
    ({ name: feedName } = parseIcsFeed(await fetchPublicCalendar(url), {
      from: new Date(now),
      to: new Date(now + 86_400_000),
      timezone: ctx.family.timezone,
    }));
  } catch (error) {
    return { error: error instanceof PageFetchError ? error.message : "That link didn't give us a calendar we can read." };
  }
  const name = String(formData.get("name") ?? "").trim().slice(0, 80) || feedName || "Team calendar";

  // Feed sources are written by the server; the parent was checked above
  const { data: source, error } = await createAdminClient()
    .from("calendar_sources")
    .insert({
      family_id: ctx.family.id,
      owner_member_id: ctx.me.id,
      user_id: ctx.user.id,
      connected_account_id: null,
      // Feeds have no provider calendar id; a stable hash of the link stands in
      external_calendar_id: `ics:${createHash("sha256").update(url).digest("hex").slice(0, 32)}`,
      name,
      share_mode: "details",
      ics_url: url,
      default_member_ids: memberIds,
      default_event_type: eventType,
    })
    .select("id")
    .single();
  if (error?.code === "23505") return { error: "That calendar is already on your family calendar." };
  if (error || !source) return { error: "Couldn't add that calendar." };

  const result = await syncSource(source.id);
  refresh();
  return result === "ok"
    ? { message: `Added ${name}. Its events are on the family calendar.` }
    : { message: `Added ${name}. We'll keep trying to load its events.` };
}

// The parent's own feed, checked through their session (RLS: owners only)
async function ownFeed(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  const { data } = await supabase
    .from("calendar_sources")
    .select("id")
    .eq("id", String(formData.get("id") ?? ""))
    .eq("family_id", ctx.family.id)
    .not("ics_url", "is", null)
    .maybeSingle();
  return data?.id ?? null;
}

export async function syncCalendarFeed(formData: FormData) {
  const id = await ownFeed(formData);
  if (!id) return;
  await syncSource(id);
  refresh();
}

// Removes the feed and its events from the family calendar
export async function removeCalendarFeed(formData: FormData) {
  const id = await ownFeed(formData);
  if (!id) return;
  await createAdminClient().from("calendar_sources").delete().eq("id", id);
  refresh();
}
