"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireParentMode } from "@/lib/dal";
import { isShareMode } from "@/lib/calendar-sync/rows";
import { syncAccountCalendars, syncSource } from "@/lib/calendar-sync/sync";
import { revokeAtProvider } from "@/lib/connected-accounts";
import type { Provider } from "@/lib/oauth-providers";

export async function disconnectAccount(formData: FormData) {
  await requireParentMode();
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  // RLS: a parent can only see (and delete) their own accounts
  const { data: account } = await supabase.from("connected_accounts").select("id, provider").eq("id", id).maybeSingle();
  if (!account) return;

  await revokeAtProvider(account.id, account.provider as Provider);
  // Deleting the row also deletes its tokens from Vault (trigger)
  await supabase.from("connected_accounts").delete().eq("id", account.id);
  refresh();
}

// How one of the parent's calendars shows on the family calendar. Syncs it
// right away so the change shows up (or disappears) at once.
export async function setCalendarShareMode(formData: FormData) {
  await requireParentMode();
  const id = String(formData.get("id") ?? "");
  const mode = formData.get("share_mode");
  if (!isShareMode(mode)) return;
  const supabase = await createClient();
  // RLS: only the calendar's owner can change it
  const { data: updated } = await supabase
    .from("calendar_sources")
    .update({ share_mode: mode })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (!updated) return;
  await syncSource(updated.id);
  refresh();
}

// Looks up the account's calendars again (new or renamed ones)
export async function refreshCalendars(formData: FormData) {
  await requireParentMode();
  const supabase = await createClient();
  const { data: account } = await supabase
    .from("connected_accounts")
    .select("id")
    .eq("id", String(formData.get("id") ?? ""))
    .maybeSingle();
  if (!account) return;
  await syncAccountCalendars(account.id);
  refresh();
}
