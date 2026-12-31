import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccessToken } from "@/lib/connected-accounts";
import { grantedAccess, type Provider } from "@/lib/oauth-providers";
import { todayIn } from "@/lib/weeks";
import { extractEvents, isScanConfigured, type ExtractedEvent } from "./extract";
import { MailboxError, recentMessages, type MailMessage } from "./mailbox";
import { eventKey, suggestionFromEvent } from "./suggest";

// First scan looks back two weeks; later scans overlap the last one by a day
// so mail that arrived mid-scan isn't missed (already-read ids are skipped).
const FIRST_SCAN_DAYS = 14;
const OVERLAP_MS = 24 * 60 * 60 * 1000;
const MESSAGES_PER_SCAN = 40;
const EMAILS_PER_CALL = 8;

export type ScanResult =
  | { status: "ok"; read: number; suggested: number }
  | { status: "skipped" | "needs_reconnect" | "unavailable" | "failed" };

export async function scanAccount(accountId: string): Promise<ScanResult> {
  if (!isScanConfigured()) return { status: "unavailable" };
  const admin = createAdminClient();
  const startedAt = new Date();

  // Service role bypasses RLS: every query below filters by this account's family
  const { data: account } = await admin
    .from("connected_accounts")
    .select("id, family_id, user_id, provider, scopes, status, mail_scanned_at, families(timezone)")
    .eq("id", accountId)
    .maybeSingle();
  if (!account || account.status !== "active" || !grantedAccess(account.scopes).mail) return { status: "skipped" };
  const familyId = account.family_id;
  const timezone = account.families?.timezone ?? "America/Chicago";

  const token = await getAccessToken(account.id);
  if (!token) return { status: "needs_reconnect" };

  const firstScan = new Date(startedAt.getTime() - FIRST_SCAN_DAYS * 24 * 60 * 60 * 1000);
  const since = account.mail_scanned_at
    ? new Date(Math.max(Date.parse(account.mail_scanned_at) - OVERLAP_MS, firstScan.getTime()))
    : firstScan;

  const { data: logged } = await admin
    .from("email_scan_log")
    .select("external_message_id")
    .eq("connected_account_id", account.id)
    .neq("outcome", "failed")
    .gte("scanned_at", new Date(since.getTime() - OVERLAP_MS).toISOString());
  const skip = new Set((logged ?? []).map((row) => row.external_message_id));

  let messages: MailMessage[];
  try {
    messages = await recentMessages(account.provider as Provider, token, since, MESSAGES_PER_SCAN, skip);
  } catch (error) {
    // 401/403 with a fresh token: access was withdrawn or the mail scope is gone
    const lost = error instanceof MailboxError && (error.status === 401 || error.status === 403);
    await admin
      .from("connected_accounts")
      .update({ status: lost ? "needs_reconnect" : "active", last_error: String(error).slice(0, 300) })
      .eq("id", account.id);
    return { status: lost ? "needs_reconnect" : "failed" };
  }

  const [{ data: members }, { data: existingSuggestions }, { data: existingEvents }] = await Promise.all([
    admin.from("family_members").select("id, display_name").eq("family_id", familyId).is("archived_at", null).in("role", ["parent", "child"]),
    admin.from("event_suggestions").select("title, starts_at").eq("family_id", familyId).eq("user_id", account.user_id),
    admin.from("calendar_events").select("title, starts_at").eq("family_id", familyId).gte("starts_at", startedAt.toISOString()),
  ]);
  const seen = new Set([...(existingSuggestions ?? []), ...(existingEvents ?? [])].map(eventKey));
  const ctx = { today: todayIn(timezone, startedAt), timezone, memberNames: (members ?? []).map((m) => m.display_name) };

  let suggested = 0;
  let failedCall = false;
  for (let i = 0; i < messages.length; i += EMAILS_PER_CALL) {
    const batch = messages.slice(i, i + EMAILS_PER_CALL);
    let found: Map<string, ExtractedEvent[]> = new Map();
    let model: string | null = null;
    try {
      ({ events: found, model } = await extractEvents(batch, ctx));
    } catch (error) {
      if (!(error instanceof Anthropic.APIError)) throw error;
      console.error("Email scan call failed", error.status, error.message);
      failedCall = true;
      // Rate limits and auth problems won't clear within this run
      if (error instanceof Anthropic.RateLimitError || error instanceof Anthropic.AuthenticationError) break;
    }

    for (const message of batch) {
      const events = found.get(message.id);
      const rows = (events ?? [])
        .map((event) => suggestionFromEvent(event, { timezone, members: members ?? [], now: startedAt }))
        .filter((draft) => draft !== null)
        .filter((draft) => {
          const key = eventKey(draft);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((draft) => ({
          ...draft,
          family_id: familyId,
          user_id: account.user_id,
          connected_account_id: account.id,
          email_subject: message.subject.slice(0, 300) || null,
          email_from: message.from.slice(0, 300) || null,
          email_received_at: message.receivedAt,
        }));

      if (rows.length > 0) {
        const { error } = await admin.from("event_suggestions").insert(rows);
        if (!error) suggested += rows.length;
      }
      await admin.from("email_scan_log").upsert(
        {
          family_id: familyId,
          connected_account_id: account.id,
          external_message_id: message.id,
          received_at: message.receivedAt,
          outcome: events === undefined ? "failed" : rows.length > 0 ? "events" : "none",
          model,
        },
        { onConflict: "connected_account_id,external_message_id" },
      );
    }
  }

  // Move the window forward only when every email was read; failed ones retry
  await admin
    .from("connected_accounts")
    .update(failedCall ? { last_error: "Some emails couldn't be read; they'll be retried." } : { mail_scanned_at: startedAt.toISOString(), last_error: null })
    .eq("id", account.id);
  return { status: "ok", read: messages.length, suggested };
}

// Every active account that allowed mail access, least recently scanned first,
// so a run that stops early doesn't starve the same accounts each time
export async function accountsToScan() {
  const { data } = await createAdminClient()
    .from("connected_accounts")
    .select("id, scopes")
    .eq("status", "active")
    .order("mail_scanned_at", { ascending: true, nullsFirst: true });
  return (data ?? []).filter((a) => grantedAccess(a.scopes).mail).map((a) => a.id);
}
