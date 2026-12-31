import { NextResponse, type NextRequest } from "next/server";
import { isCronAuthorized } from "@/lib/cron";
import { accountsWithCalendars, syncAccountCalendars } from "@/lib/calendar-sync/sync";

export const maxDuration = 300;

// Stop starting new accounts with a minute to spare; the rest go next run
const BUDGET_MS = 240_000;

// Pulls parents' shared calendars into the family calendar. Call every 15–30
// minutes with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const started = Date.now();
  const ids = await accountsWithCalendars();
  const results = [];
  for (const id of ids) {
    if (Date.now() - started > BUDGET_MS) break;
    try {
      results.push({ id, status: await syncAccountCalendars(id) });
    } catch (error) {
      console.error("Calendar sync failed for account", id, error);
      results.push({ id, status: "failed" });
    }
  }
  return NextResponse.json({ ok: true, accounts: ids.length, synced: results.length, results });
}
