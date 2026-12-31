import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { requireParentMode } from "@/lib/dal";
import { ACCOUNT_TYPE_LABELS, grantedAccess, type AccountType } from "@/lib/oauth-providers";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/weeks";
import { EventForm, type CopyTarget } from "./event-form";

export const metadata: Metadata = { title: "Add an event · Famfare" };

export default function NewEventPage() {
  return (
    <AppPage fallback="Getting the calendar ready…">
      <NewEvent />
    </AppPage>
  );
}

async function NewEvent() {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  // RLS: only this parent's own accounts and calendars
  const [{ data: accounts }, { data: calendars }] = await Promise.all([
    supabase.from("connected_accounts").select("id, email, account_type, scopes, status").order("created_at"),
    supabase.from("calendar_sources").select("id, name, color, connected_account_id").eq("can_write", true).order("name"),
  ]);

  const targets: CopyTarget[] = [];
  const needsReconnect: string[] = [];
  for (const account of accounts ?? []) {
    const access = grantedAccess(account.scopes);
    if (!access.calendar) continue;
    if (account.status !== "active" || !access.calendarWrite) {
      needsReconnect.push(`${account.email} (${ACCOUNT_TYPE_LABELS[account.account_type as AccountType]})`);
      continue;
    }
    for (const c of calendars ?? []) {
      if (c.connected_account_id === account.id) targets.push({ id: c.id, name: c.name, color: c.color, account: account.email });
    }
  }

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader back={{ href: "/calendar", label: "Calendar" }} title="Add an event" subtitle="It goes on the family calendar." />
      <EventForm
        members={ctx.members}
        today={todayIn(ctx.family.timezone)}
        calendars={targets}
        needsReconnect={needsReconnect}
      />
    </>
  );
}
