import { SubmitButton } from "@/components/form";
import { Card, buttonClass } from "@/components/ui";
import { isConnectConfigured } from "@/lib/connected-accounts";
import { ACCOUNT_TYPE_LABELS, CONNECT_CHOICES, grantedAccess, type AccountType, type ConnectChoice } from "@/lib/oauth-providers";
import { createClient } from "@/lib/supabase/server";
import type { ShareMode } from "@/lib/calendar-sync/rows";
import { CalendarShareSelect } from "./calendar-share-select";
import { disconnectAccount, refreshCalendars } from "./connection-actions";

const CONNECT_ERRORS: Record<string, string> = {
  cancelled: "Connecting was cancelled. Nothing was saved.",
  denied: "The account didn't allow Famfare. Work and school accounts may need their IT admin to approve it.",
  expired: "That took too long or was started in another browser. Please try again.",
  unavailable: "Connecting that kind of account isn't set up on this server yet.",
  failed: "We couldn't connect that account. Please try again.",
};

// Accounts that sign in to a work tenant are reconnected with the 365 choice
const RECONNECT_CHOICE: Record<AccountType, ConnectChoice> = {
  google: "google",
  microsoft_personal: "outlook",
  microsoft_work: "microsoft365",
};

function connectHref(choice: ConnectChoice) {
  return `/api/connections/connect/${choice}`;
}

// The signed-in parent's own email and calendar accounts. Co-parents connect
// theirs separately and can't see each other's.
export async function ConnectedAccounts({ connected, error }: { connected?: string; error?: string }) {
  const supabase = await createClient();
  const [{ data: accounts }, { data: calendars }] = await Promise.all([
    supabase.from("connected_accounts").select("id, account_type, email, scopes, status").order("created_at"),
    supabase.from("calendar_sources").select("id, connected_account_id, name, color, share_mode, last_error").order("name"),
  ]);

  const choices = (Object.keys(CONNECT_CHOICES) as ConnectChoice[]).filter((choice) =>
    isConnectConfigured(CONNECT_CHOICES[choice].provider),
  );

  return (
    <Card id="connected-accounts" className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Connect your email and calendar. Famfare looks for school, sports and party emails to suggest family events, and
        you choose which of your calendar events the family sees. We never send email, and we add events to your calendars
        only when you ask.
      </p>

      {connected && (
        <p role="status" className="rounded-2xl bg-pistachio px-4 py-3 text-sm font-medium">
          Connected {connected}.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm font-medium text-[#9b1c35]">
          {CONNECT_ERRORS[error] ?? CONNECT_ERRORS.failed}
        </p>
      )}

      {accounts && accounts.length > 0 && (
        <ul className="flex flex-col gap-2">
          {accounts.map((account) => {
            const type = account.account_type as AccountType;
            const access = grantedAccess(account.scopes);
            const missing = [!access.mail && "email", !access.calendar && "calendar"].filter(Boolean).join(" and ");
            return (
              <li key={account.id} className="flex flex-col gap-1 rounded-3xl bg-field px-4 py-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{account.email}</p>
                    <p className="text-xs text-muted">{ACCOUNT_TYPE_LABELS[type]}</p>
                  </div>
                  <form action={disconnectAccount}>
                    <input type="hidden" name="id" value={account.id} />
                    <SubmitButton variant="ghost" pendingText="Disconnecting…" className="!px-3 !py-1.5 text-sm text-[#9b1c35]">
                      Disconnect
                    </SubmitButton>
                  </form>
                </div>
                {account.status === "needs_reconnect" ? (
                  <p className="text-sm">
                    Famfare lost access to this account.{" "}
                    <a href={connectHref(RECONNECT_CHOICE[type])} className="font-bold text-table underline">
                      Reconnect
                    </a>
                  </p>
                ) : (
                  missing && (
                    <p className="text-sm">
                      You didn&apos;t allow {missing} access.{" "}
                      <a href={connectHref(RECONNECT_CHOICE[type])} className="font-bold text-table underline">
                        Connect again
                      </a>{" "}
                      and leave both boxes ticked.
                    </p>
                  )
                )}
                {account.status === "active" && access.calendar && (
                  <AccountCalendars
                    accountId={account.id}
                    calendars={(calendars ?? []).filter((c) => c.connected_account_id === account.id)}
                    reconnectHref={access.calendarWrite ? null : connectHref(RECONNECT_CHOICE[type])}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {choices.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {choices.map((choice) => (
            // A plain link: the route redirects to the provider's sign-in page
            <a key={choice} href={connectHref(choice)} className={buttonClass("secondary", "sm")}>
              Connect {CONNECT_CHOICES[choice].label}
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">Connecting accounts isn&apos;t set up on this server yet.</p>
      )}
    </Card>
  );
}

type CalendarRow = { id: string; name: string; color: string | null; share_mode: string; last_error: string | null };

function AccountCalendars({
  accountId,
  calendars,
  reconnectHref,
}: {
  accountId: string;
  calendars: CalendarRow[];
  // Set when the account was connected read-only and can't take new events
  reconnectHref: string | null;
}) {
  return (
    <div className="mt-2 flex flex-col gap-2 border-t border-ink/10 pt-3">
      <p className="text-xs font-semibold text-muted">Calendars on the family calendar</p>
      {calendars.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {calendars.map((c) => (
            <li key={c.id}>
              <CalendarShareSelect id={c.id} name={c.name} mode={c.share_mode as ShareMode} color={c.color} />
              {c.last_error && c.share_mode !== "off" && (
                <p className="mt-1 pl-5 text-xs text-[#9b1c35]">Couldn&apos;t sync lately; we&apos;ll keep trying.</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No calendars found yet.</p>
      )}
      <form action={refreshCalendars}>
        <input type="hidden" name="id" value={accountId} />
        <SubmitButton variant="ghost" pendingText="Looking…" className="!px-0 !py-1 text-sm">
          {calendars.length > 0 ? "Sync now" : "Find my calendars"}
        </SubmitButton>
      </form>
      {reconnectHref && (
        <p className="text-sm">
          To add events from Famfare to these calendars,{" "}
          <a href={reconnectHref} className="font-bold text-table underline">
            reconnect
          </a>{" "}
          and allow it.
        </p>
      )}
      <p className="text-xs text-muted">
        “Show as busy” shares only the time. Events marked private in your calendar always show as busy.
      </p>
    </div>
  );
}
