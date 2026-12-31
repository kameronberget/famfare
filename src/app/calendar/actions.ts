"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import type { FormState } from "@/components/form";
import { EVENT_TYPES, eventTiming, isIsoDate, type EventType } from "@/lib/calendar";
import { copyEventToCalendars, deleteEventCopies } from "@/lib/calendar-sync/sync";
import { requireParentMode } from "@/lib/dal";
import { eventKey } from "@/lib/mail-scan/suggest";
import { scanAccount } from "@/lib/mail-scan/scan";
import { isScanConfigured } from "@/lib/mail-scan/extract";
import { grantedAccess } from "@/lib/oauth-providers";
import { createClient } from "@/lib/supabase/server";

// "Scan my email now": reads new mail in the signed-in parent's own accounts
export async function scanMyEmail(): Promise<FormState> {
  await requireParentMode();
  if (!isScanConfigured()) return { error: "Email scanning isn't set up on this server yet." };
  const supabase = await createClient();
  // RLS: only this parent's accounts
  const { data: accounts } = await supabase.from("connected_accounts").select("id, scopes, status");
  const mail = (accounts ?? []).filter((a) => grantedAccess(a.scopes).mail);
  if (mail.length === 0) return { error: "Connect an email account in Family settings first." };

  let read = 0;
  let suggested = 0;
  let problems = 0;
  for (const account of mail) {
    const result = await scanAccount(account.id);
    if (result.status === "ok") {
      read += result.read;
      suggested += result.suggested;
    } else if (result.status !== "skipped") {
      problems += 1;
    }
  }
  refresh();
  if (problems > 0 && read === 0) return { error: "We couldn't read your email. Check Family settings; an account may need reconnecting." };
  if (read === 0) return { message: "No new email since the last check." };
  const found = suggested === 0 ? "no new events" : suggested === 1 ? "1 event" : `${suggested} events`;
  return { message: `Read ${read} new ${read === 1 ? "email" : "emails"} and found ${found}.` };
}

export async function acceptSuggestion(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const id = String(formData.get("id") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 200);
  if (!title) return { error: "Give the event a name." };
  const activeIds = new Set(ctx.members.map((m) => m.id));
  const memberIds = formData.getAll("member_ids").map(String).filter((m) => activeIds.has(m));
  const visibility = formData.get("parents_only") ? "parents_only" : "family";

  const supabase = await createClient();
  const { data: suggestion } = await supabase
    .from("event_suggestions")
    .select("*")
    .eq("id", id)
    .eq("status", "pending")
    .maybeSingle();
  if (!suggestion) return { error: "That suggestion is gone. Refresh the page." };

  // A co-parent may already have added the same event from their own email
  const { data: sameStart } = await supabase
    .from("calendar_events")
    .select("id, title, starts_at")
    .eq("family_id", ctx.family.id)
    .eq("starts_at", suggestion.starts_at);
  const key = eventKey({ title, starts_at: suggestion.starts_at });
  let eventId = (sameStart ?? []).find((e) => eventKey(e) === key)?.id;

  if (!eventId) {
    const { data: created, error } = await supabase
      .from("calendar_events")
      .insert({
        family_id: ctx.family.id,
        source: "email",
        title,
        description: suggestion.description,
        location: suggestion.location,
        starts_at: suggestion.starts_at,
        ends_at: suggestion.ends_at,
        all_day: suggestion.all_day,
        member_ids: memberIds,
        event_type: suggestion.event_type,
        visibility,
        created_by_member_id: ctx.me.id,
      })
      .select("id")
      .single();
    if (error || !created) return { error: "Couldn't add that event." };
    eventId = created.id;
  }

  await supabase
    .from("event_suggestions")
    .update({ status: "accepted", calendar_event_id: eventId, decided_at: new Date().toISOString() })
    .eq("id", suggestion.id);
  refresh();
  return { message: "Added to the family calendar." };
}

export async function dismissSuggestion(formData: FormData) {
  await requireParentMode();
  const supabase = await createClient();
  await supabase
    .from("event_suggestions")
    .update({ status: "dismissed", decided_at: new Date().toISOString() })
    .eq("id", String(formData.get("id") ?? ""))
    .eq("status", "pending");
  refresh();
}

// Removes an event added by hand or from email. Synced events follow their
// source calendar instead (RLS refuses them here).
export async function removeEvent(formData: FormData) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  // Looked up as the parent first: RLS confirms it's removable before any
  // copies in connected calendars are touched
  const { data: event } = await supabase
    .from("calendar_events")
    .select("id")
    .eq("id", String(formData.get("id") ?? ""))
    .eq("family_id", ctx.family.id)
    .neq("source", "calendar")
    .maybeSingle();
  if (!event) return;
  await deleteEventCopies(event.id, ctx.family.id);
  await supabase.from("calendar_events").delete().eq("id", event.id);
  refresh();
}

function field(formData: FormData, key: string, max: number) {
  const value = String(formData.get(key) ?? "").trim();
  return value ? value.slice(0, max) : null;
}

// A parent adds an event by hand, optionally also to their own calendars
export async function createEvent(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireParentMode();
  const title = field(formData, "title", 200);
  if (!title) return { error: "Give the event a name." };
  const date = field(formData, "date", 10);
  if (!isIsoDate(date)) return { error: "Pick a date." };

  const allDay = Boolean(formData.get("all_day"));
  const startTime = allDay ? null : field(formData, "start_time", 5);
  if (!allDay && !startTime) return { error: "Pick a start time, or make it all day." };
  const timing = eventTiming(
    {
      date,
      start_time: startTime,
      end_date: allDay ? field(formData, "end_date", 10) : null,
      end_time: allDay ? null : field(formData, "end_time", 5),
    },
    ctx.family.timezone,
  );
  if (!timing) return { error: "That date or time doesn't look right." };
  if (!allDay && field(formData, "end_time", 5) && !timing.ends_at) return { error: "The end time is before the start." };

  const type = String(formData.get("event_type") ?? "other");
  const activeIds = new Set(ctx.members.map((m) => m.id));
  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("calendar_events")
    .insert({
      family_id: ctx.family.id,
      source: "manual",
      title,
      description: field(formData, "description", 1000),
      location: field(formData, "location", 300),
      ...timing,
      member_ids: formData.getAll("member_ids").map(String).filter((id) => activeIds.has(id)),
      event_type: (EVENT_TYPES as readonly string[]).includes(type) ? (type as EventType) : "other",
      visibility: formData.get("parents_only") ? "parents_only" : "family",
      created_by_member_id: ctx.me.id,
    })
    .select("id, family_id, title, description, location, starts_at, ends_at, all_day")
    .single();
  if (error || !event) return { error: "Couldn't add that event." };

  const failed = await copyEventToCalendars(
    event,
    formData.getAll("copy_to").map(String),
    ctx.user.id,
    ctx.family.timezone,
  );
  redirect(failed.length > 0 ? `/calendar?not_copied=${encodeURIComponent(failed.join(", "))}` : "/calendar");
}

export type FeedState = { error?: string; url?: string; off?: boolean } | undefined;

// intent=create: a new private feed link for calendar apps (the old link stops
// working). intent=off: no link works until a new one is made.
export async function manageFeed(_prev: FeedState, formData: FormData): Promise<FeedState> {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  if (formData.get("intent") === "off") {
    const { error } = await supabase.rpc("revoke_calendar_feed", { p_family_id: ctx.family.id });
    if (error) return { error: "Couldn't turn the link off." };
    refresh();
    return { off: true };
  }
  const { data: token, error } = await supabase.rpc("create_calendar_feed", { p_family_id: ctx.family.id });
  if (error || !token) return { error: "Couldn't make a feed link." };
  const origin = (await headers()).get("origin") ?? "";
  refresh();
  return { url: `${origin}/api/calendar-feed/${token}.ics` };
}
