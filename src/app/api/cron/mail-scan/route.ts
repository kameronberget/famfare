import { NextResponse, type NextRequest } from "next/server";
import { isCronAuthorized } from "@/lib/cron";
import { isScanConfigured } from "@/lib/mail-scan/extract";
import { accountsToScan, scanAccount } from "@/lib/mail-scan/scan";

export const maxDuration = 300;

// Stop starting new accounts with a minute to spare; the rest go next run
const BUDGET_MS = 240_000;

// Reads new mail in every connected account and suggests family events.
// Call every few hours with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isScanConfigured()) return NextResponse.json({ error: "ANTHROPIC_API_KEY isn't set" }, { status: 503 });

  const started = Date.now();
  const ids = await accountsToScan();
  const results = [];
  for (const id of ids) {
    if (Date.now() - started > BUDGET_MS) break;
    try {
      results.push({ id, ...(await scanAccount(id)) });
    } catch (error) {
      console.error("Mail scan failed for account", id, error);
      results.push({ id, status: "failed" });
    }
  }
  return NextResponse.json({ ok: true, accounts: ids.length, scanned: results.length, results });
}
