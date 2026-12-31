import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCronAuthorized } from "@/lib/cron";
import { isPushConfigured, sendToFamily } from "@/lib/push";
import { voteReminder } from "@/lib/reminders";

// Voting-night reminder. Call on a schedule (e.g. Sunday 6 pm) with
// `Authorization: Bearer $CRON_SECRET`; Vercel Cron sends this header itself.
// Reminds every family with an open ballot who hasn't voted yet.

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isPushConfigured()) return NextResponse.json({ error: "Push isn't configured" }, { status: 503 });

  const admin = createAdminClient();
  const now = new Date().toISOString();
  const { data: weeks } = await admin
    .from("meal_weeks")
    .select("id, family_id, week_start, voting_closes_at")
    .eq("status", "voting")
    .or(`voting_closes_at.is.null,voting_closes_at.gt.${now}`);

  const results = [];
  for (const week of weeks ?? []) {
    // Service role bypasses RLS: filter every query by family explicitly
    const [{ data: members }, { data: votes }] = await Promise.all([
      admin
        .from("family_members")
        .select("id, display_name")
        .eq("family_id", week.family_id)
        .is("archived_at", null)
        .in("role", ["parent", "child"]),
      admin.from("meal_votes").select("member_id").eq("family_id", week.family_id).eq("meal_week_id", week.id),
    ]);

    const voted = new Set((votes ?? []).map((v) => v.member_id));
    const waiting = (members ?? []).filter((m) => !voted.has(m.id)).map((m) => m.display_name);
    const payload = voteReminder(week, waiting);
    if (!payload) continue;

    const { sent } = await sendToFamily(week.family_id, payload);
    results.push({ week: week.id, waiting: waiting.length, sent });
  }

  return NextResponse.json({ ok: true, reminded: results.length, results });
}
