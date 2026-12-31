import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccessToken } from "@/lib/connected-accounts";
import { grantedAccess, type Provider } from "@/lib/oauth-providers";
import { CalendarApiError, createRemoteEvent, deleteRemoteEvent, listCalendars, listEvents, type OutgoingEvent } from "./providers";
import type { EventType } from "@/lib/calendar";
import { fetchPublicCalendar } from "@/lib/public-fetch";
import { parseIcsFeed } from "./ics";
import { syncedEventRows, type ShareMode } from "./rows";

// The family calendar shows synced events from yesterday through two months out
const PAST_MS = 24 * 60 * 60 * 1000;
const AHEAD_MS = 60 * 24 * 60 * 60 * 1000;
// Team and school feeds cover whole seasons
const FEED_AHEAD_MS = 180 * 24 * 60 * 60 * 1000;

type AccountRow = { id: string; family_id: string; member_id: string; user_id: string; provider: string };

async function markLost(accountId: string | null, error: unknown) {
  if (!accountId) return false;
  // 401/403 with a fresh token: access was withdrawn or the calendar scope is gone
  const lost = error instanceof CalendarApiError && (error.status === 401 || error.status === 403);
  if (lost) {
    await createAdminClient()
      .from("connected_accounts")
      .update({ status: "needs_reconnect", last_error: String(error).slice(0, 300) })
      .eq("id", accountId);
  }
  return lost;
}

// Finds the account's calendars: new ones start unshared, so nothing reaches
// the family until the parent chooses; calendars deleted at the provider go
// (taking their synced events with them).
export async function refreshCalendarList(account: AccountRow, token: string) {
  const admin = createAdminClient();
  const calendars = await listCalendars(account.provider as Provider, token);
  if (calendars.length > 0) {
    await admin.from("calendar_sources").upsert(
      calendars.map((c) => ({
        family_id: account.family_id,
        owner_member_id: account.member_id,
        user_id: account.user_id,
        connected_account_id: account.id,
        external_calendar_id: c.id,
        name: c.name.slice(0, 200),
        color: c.color,
        can_write: c.canWrite,
      })),
      // Leaves share_mode alone on calendars it already knows
      { onConflict: "connected_account_id,external_calendar_id" },
    );
  }
  const { data: known } = await admin
    .from("calendar_sources")
    .select("id, external_calendar_id")
    .eq("connected_account_id", account.id);
  const present = new Set(calendars.map((c) => c.id));
  const gone = (known ?? []).filter((k) => !present.has(k.external_calendar_id)).map((k) => k.id);
  if (gone.length > 0) await admin.from("calendar_sources").delete().in("id", gone);
}

// Brings one shared calendar's events in line with its source for the window:
// a connected account's calendar, or a calendar feed (iCal link)
export async function syncSource(sourceId: string, token?: string): Promise<"ok" | "off" | "needs_reconnect" | "failed"> {
  const admin = createAdminClient();
  const { data: source } = await admin
    .from("calendar_sources")
    .select(
      "id, family_id, owner_member_id, connected_account_id, external_calendar_id, share_mode, ics_url, default_member_ids, default_event_type, families(timezone), family_members(display_name), connected_accounts(provider)",
    )
    .eq("id", sourceId)
    .maybeSingle();
  if (!source) return "failed";

  if (source.share_mode === "off") {
    await admin.from("calendar_events").delete().eq("calendar_source_id", source.id);
    return "off";
  }

  const isFeed = Boolean(source.ics_url);
  const accessToken = isFeed ? null : (token ?? (source.connected_account_id ? await getAccessToken(source.connected_account_id) : null));
  if (!isFeed && !accessToken) return "needs_reconnect";

  const now = Date.now();
  const timezone = source.families?.timezone ?? "America/Chicago";
  try {
    const events = isFeed
      ? parseIcsFeed(await fetchPublicCalendar(source.ics_url!), {
          from: new Date(now - PAST_MS),
          to: new Date(now + FEED_AHEAD_MS),
          timezone,
        }).events
      : await listEvents(
          source.connected_accounts?.provider as Provider,
          accessToken!,
          source.external_calendar_id,
          new Date(now - PAST_MS),
          new Date(now + AHEAD_MS),
          timezone,
        );
    // Events Famfare itself added to this calendar are already on the family
    // calendar; syncing them back would show them twice
    const { data: copies } = await admin
      .from("calendar_event_copies")
      .select("external_event_id")
      .eq("calendar_source_id", source.id);
    const ours = new Set((copies ?? []).map((c) => c.external_event_id));
    const rows = syncedEventRows(events.filter((e) => !ours.has(e.uid)), {
      id: source.id,
      familyId: source.family_id,
      ownerMemberId: source.owner_member_id,
      ownerName: source.family_members?.display_name ?? "Parent",
      mode: source.share_mode as ShareMode,
      ...(isFeed ? { memberIds: source.default_member_ids, eventType: source.default_event_type as EventType } : {}),
    });

    if (rows.length > 0) {
      const { error } = await admin.from("calendar_events").upsert(rows, { onConflict: "calendar_source_id,external_uid" });
      if (error) throw new Error(error.message);
    }
    // Anything no longer in the source (deleted, moved out of the window, or
    // now hidden as free time) leaves the family calendar
    const keep = new Set(rows.map((r) => r.external_uid));
    const { data: existing } = await admin
      .from("calendar_events")
      .select("id, external_uid")
      .eq("calendar_source_id", source.id);
    const stale = (existing ?? []).filter((e) => !keep.has(e.external_uid ?? "")).map((e) => e.id);
    for (let i = 0; i < stale.length; i += 200) {
      await admin.from("calendar_events").delete().in("id", stale.slice(i, i + 200));
    }

    await admin
      .from("calendar_sources")
      .update({ last_synced_at: new Date().toISOString(), last_error: null })
      .eq("id", source.id);
    return "ok";
  } catch (error) {
    if (await markLost(source.connected_account_id, error)) return "needs_reconnect";
    await admin.from("calendar_sources").update({ last_error: String(error).slice(0, 300) }).eq("id", source.id);
    return "failed";
  }
}

// Refreshes the calendar list, then syncs every shared calendar on the account
export async function syncAccountCalendars(accountId: string) {
  const admin = createAdminClient();
  const { data: account } = await admin
    .from("connected_accounts")
    .select("id, family_id, member_id, user_id, provider, scopes, status")
    .eq("id", accountId)
    .maybeSingle();
  if (!account || account.status !== "active" || !grantedAccess(account.scopes).calendar) return "skipped" as const;

  const token = await getAccessToken(account.id);
  if (!token) return "needs_reconnect" as const;
  try {
    await refreshCalendarList(account, token);
  } catch (error) {
    if (await markLost(account.id, error)) return "needs_reconnect" as const;
    return "failed" as const;
  }

  const { data: sources } = await admin
    .from("calendar_sources")
    .select("id")
    .eq("connected_account_id", account.id)
    .neq("share_mode", "off");
  for (const source of sources ?? []) await syncSource(source.id, token);
  return "ok" as const;
}

export async function accountsWithCalendars() {
  const { data } = await createAdminClient().from("connected_accounts").select("id, scopes").eq("status", "active");
  return (data ?? []).filter((a) => grantedAccess(a.scopes).calendar).map((a) => a.id);
}

// Adds a Famfare event to calendars the parent picked. Only their own
// writable calendars on accounts that allowed adding events are used.
// Returns the names of calendars that couldn't take it.
export async function copyEventToCalendars(
  event: OutgoingEvent & { id: string; family_id: string },
  sourceIds: string[],
  userId: string,
  timezone: string,
): Promise<string[]> {
  if (sourceIds.length === 0) return [];
  const admin = createAdminClient();
  // Service role bypasses RLS: restrict to this user's calendars in this family
  const { data: sources } = await admin
    .from("calendar_sources")
    .select("id, name, external_calendar_id, connected_account_id, can_write, connected_accounts(provider, scopes, status)")
    .in("id", sourceIds)
    .eq("user_id", userId)
    .eq("family_id", event.family_id);

  const failed: string[] = [];
  for (const source of sources ?? []) {
    const account = source.connected_accounts;
    // Only a connected account's own calendars take new events (not feeds)
    if (!source.can_write || !source.connected_account_id || !account || account.status !== "active" || !grantedAccess(account.scopes).calendarWrite) {
      failed.push(source.name);
      continue;
    }
    try {
      const token = await getAccessToken(source.connected_account_id);
      if (!token) throw new Error("needs reconnect");
      const externalId = await createRemoteEvent(account.provider as Provider, token, source.external_calendar_id, event, timezone);
      await admin.from("calendar_event_copies").insert({
        family_id: event.family_id,
        calendar_event_id: event.id,
        calendar_source_id: source.id,
        external_event_id: externalId,
      });
    } catch (error) {
      console.error("Adding event to calendar failed", source.id, error);
      await markLost(source.connected_account_id, error);
      failed.push(source.name);
    }
  }
  return failed;
}

// Removes the copies of a Famfare event from every calendar it was added to.
// Best effort: a copy that can't be reached is left for its owner to delete.
export async function deleteEventCopies(eventId: string, familyId: string) {
  const admin = createAdminClient();
  const { data: copies } = await admin
    .from("calendar_event_copies")
    .select("id, external_event_id, calendar_sources(external_calendar_id, connected_account_id, connected_accounts(provider))")
    .eq("calendar_event_id", eventId)
    .eq("family_id", familyId);
  for (const copy of copies ?? []) {
    const source = copy.calendar_sources;
    if (!source?.connected_accounts || !source.connected_account_id) continue;
    try {
      const token = await getAccessToken(source.connected_account_id);
      if (!token) continue;
      await deleteRemoteEvent(source.connected_accounts.provider as Provider, token, source.external_calendar_id, copy.external_event_id);
    } catch (error) {
      console.error("Removing event copy failed", copy.id, error);
    }
  }
}

// Calendar feeds (iCal links) that are being shared, for the scheduled sync
export async function feedSourcesToSync() {
  const { data } = await createAdminClient()
    .from("calendar_sources")
    .select("id")
    .not("ics_url", "is", null)
    .neq("share_mode", "off")
    .order("last_synced_at", { ascending: true, nullsFirst: true });
  return (data ?? []).map((s) => s.id);
}
