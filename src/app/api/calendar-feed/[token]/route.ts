import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { buildCalendarFeed } from "@/lib/ical";
import { createAdminClient } from "@/lib/supabase/admin";

// Two months back and a year ahead keeps the feed small for apps that poll often
const PAST_MS = 60 * 24 * 60 * 60 * 1000;
const AHEAD_MS = 400 * 24 * 60 * 60 * 1000;

// The family's private iCalendar feed: GET /api/calendar-feed/{token}.ics.
// No sign-in (calendar apps can't); the token is the credential. Only family
// events are included, never parents-only ones.
export async function GET(_request: NextRequest, { params }: RouteContext<"/api/calendar-feed/[token]">) {
  const { token } = await params;
  const raw = token.replace(/\.ics$/i, "");
  if (!process.env.SUPABASE_SECRET_KEY || raw.length < 20) return new NextResponse("Not found", { status: 404 });

  const admin = createAdminClient();
  const { data: feed } = await admin
    .from("calendar_feeds")
    .select("id, family_id, families(name, timezone)")
    .eq("token_hash", createHash("sha256").update(raw).digest("hex"))
    .is("revoked_at", null)
    .maybeSingle();
  if (!feed?.families) return new NextResponse("Not found", { status: 404 });

  const now = Date.now();
  // Service role bypasses RLS: filter by the feed's family explicitly
  const [{ data: events }, { data: members }] = await Promise.all([
    admin
      .from("calendar_events")
      .select("id, title, description, location, starts_at, ends_at, all_day, updated_at, cancelled_at, member_ids")
      .eq("family_id", feed.family_id)
      .eq("visibility", "family")
      .gte("starts_at", new Date(now - PAST_MS).toISOString())
      .lte("starts_at", new Date(now + AHEAD_MS).toISOString())
      .order("starts_at")
      .limit(2000),
    admin.from("family_members").select("id, display_name").eq("family_id", feed.family_id),
    admin.from("calendar_feeds").update({ last_fetched_at: new Date(now).toISOString() }).eq("id", feed.id),
  ]);

  const names = new Map((members ?? []).map((m) => [m.id, m.display_name]));
  const body = buildCalendarFeed({
    name: feed.families.name,
    timezone: feed.families.timezone,
    events: (events ?? []).map((e) => ({
      ...e,
      who: e.member_ids.map((id) => names.get(id)).filter((n): n is string => Boolean(n)),
    })),
  });

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="famfare.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
