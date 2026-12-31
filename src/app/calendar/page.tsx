import Link from "next/link";
import type { Metadata } from "next";
import { AppPage, FamilyChrome, PageHeader } from "@/components/app-shell";
import { Avatar, Icon } from "@/components/art";
import { buttonClass, Card } from "@/components/ui";
import { EVENT_TYPE_LABELS, localDate, timeLabel, type EventType } from "@/lib/calendar";
import { requireFamily } from "@/lib/dal";
import { grantedAccess } from "@/lib/oauth-providers";
import { createClient } from "@/lib/supabase/server";
import { formatDay, todayIn } from "@/lib/weeks";
import { removeEvent } from "./actions";
import { FeedLinkCard, ScanEmailButton, SuggestionCard } from "./calendar-forms";
import { FeedsCard } from "./feeds-card";

export const metadata: Metadata = { title: "Calendar · Famfare" };

const DAYS_AHEAD = 45;

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <AppPage fallback="Opening the calendar…">
      <FamilyCalendar searchParams={searchParams} />
    </AppPage>
  );
}

function feedStatus(feed: { created_at: string; last_fetched_at: string | null } | null, timezone: string) {
  if (!feed) return null;
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: timezone, month: "short", day: "numeric" });
  return feed.last_fetched_at
    ? `A link is on. An app last checked it ${day(feed.last_fetched_at)}.`
    : `A link is on (made ${day(feed.created_at)}), but no app has used it yet.`;
}

function sourceLabel(from: string | null, subject: string | null) {
  const sender = from?.replace(/\s*<[^>]+>$/, "").replace(/^"|"$/g, "") || "an email";
  return subject ? `From ${sender}: “${subject}”` : `From ${sender}`;
}

async function FamilyCalendar({ searchParams }: Pick<PageProps<"/calendar">, "searchParams">) {
  const ctx = await requireFamily();
  const { not_copied: notCopied } = await searchParams;
  const isParent = ctx.active.role === "parent";
  const timezone = ctx.family.timezone;
  const supabase = await createClient();
  const now = new Date();
  const until = new Date(now.getTime() + DAYS_AHEAD * 24 * 60 * 60 * 1000);

  // Events still going on or starting in the next few weeks
  let eventsQuery = supabase
    .from("calendar_events")
    .select("id, source, title, location, starts_at, ends_at, all_day, member_ids, event_type, visibility")
    .eq("family_id", ctx.family.id)
    .is("cancelled_at", null)
    .lt("starts_at", until.toISOString())
    .or(`ends_at.gt.${now.toISOString()},and(ends_at.is.null,starts_at.gte.${new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString()})`)
    .order("starts_at")
    .limit(300);
  // A kid using the device sees only family events (the session is the parent's)
  if (!isParent) eventsQuery = eventsQuery.eq("visibility", "family");

  const [{ data: events }, { data: suggestions }, { data: accounts }, { data: feed }, { data: calendarFeeds }] = await Promise.all([
    eventsQuery,
    isParent
      ? supabase
          .from("event_suggestions")
          .select("id, title, description, location, starts_at, ends_at, all_day, member_ids, email_subject, email_from")
          .eq("status", "pending")
          .gte("starts_at", new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString())
          .order("starts_at")
          .limit(50)
      : Promise.resolve({ data: [] }),
    isParent ? supabase.from("connected_accounts").select("id, scopes") : Promise.resolve({ data: [] }),
    isParent
      ? supabase.from("calendar_feeds").select("created_at, last_fetched_at").eq("family_id", ctx.family.id).is("revoked_at", null).maybeSingle()
      : Promise.resolve({ data: null }),
    // Team and school calendar links this parent added
    isParent
      ? supabase
          .from("calendar_sources")
          .select("id, name, default_member_ids, last_synced_at, last_error")
          .eq("family_id", ctx.family.id)
          .not("ics_url", "is", null)
          .order("created_at")
      : Promise.resolve({ data: [] }),
  ]);

  const hasMail = (accounts ?? []).some((a) => grantedAccess(a.scopes).mail);
  const membersById = new Map(ctx.members.map((m) => [m.id, m]));
  const today = todayIn(timezone, now);

  // Group by the family-local day each event starts (ongoing ones show under today)
  const days = new Map<string, NonNullable<typeof events>>();
  for (const event of events ?? []) {
    const day = localDate(event.starts_at, timezone) < today ? today : localDate(event.starts_at, timezone);
    days.set(day, [...(days.get(day) ?? []), event]);
  }

  return (
    <>
      <FamilyChrome ctx={ctx} />
      <PageHeader
        title="Calendar"
        subtitle="What's coming up for the family."
        actions={
          isParent && (
            <>
              {hasMail && <ScanEmailButton />}
              <Link href="/calendar/new" className={buttonClass("primary")}>
                <Icon name="plus" className="size-5" />
                Add event
              </Link>
            </>
          )
        }
      />

      {isParent && typeof notCopied === "string" && (
        <Card tone="blush" className="text-sm">
          The event is on the family calendar, but we couldn&apos;t add it to {notCopied}. Check Family settings; the account
          may need reconnecting.
        </Card>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_24rem] lg:gap-6">
        <section className="flex flex-col gap-5" aria-label="Upcoming events">
          {days.size === 0 ? (
            <Card className="py-10 text-center text-muted">
              {isParent
                ? "Nothing on the calendar yet. Add an event, or approve one Famfare found in your email."
                : "Nothing on the calendar yet."}
            </Card>
          ) : (
            [...days.entries()].map(([day, dayEvents]) => (
              <div key={day} className="flex flex-col gap-2">
                <h2 className="font-display text-xl">{day === today ? `Today · ${formatDay(day)}` : formatDay(day, "long")}</h2>
                <ul className="flex flex-col gap-2">
                  {dayEvents.map((event) => (
                    <li key={event.id} className="flex items-start gap-3 rounded-[1.5rem] bg-white p-4">
                      <div className="w-24 shrink-0 text-sm font-semibold">{timeLabel(event, timezone)}</div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <p className="font-semibold">{event.title}</p>
                        {event.location && <p className="text-sm text-muted">{event.location}</p>}
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <span className="rounded-full bg-field px-2 py-0.5">{EVENT_TYPE_LABELS[event.event_type as EventType]}</span>
                          {event.visibility === "parents_only" && <span className="rounded-full bg-lavender px-2 py-0.5">Parents only</span>}
                          {event.member_ids.map((id) => {
                            const member = membersById.get(id);
                            return member ? <Avatar key={id} member={member} className="size-6" label={false} /> : null;
                          })}
                        </div>
                      </div>
                      {isParent && event.source !== "calendar" && (
                        <form action={removeEvent}>
                          <input type="hidden" name="id" value={event.id} />
                          <button type="submit" className="text-sm font-bold text-[#9b1c35]" aria-label={`Remove ${event.title}`}>
                            Remove
                          </button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>

        {isParent && (
          <aside className="flex flex-col gap-3" aria-label="Suggestions from your email">
            <h2 className="font-display text-2xl">From your email</h2>
            {!hasMail ? (
              <Card className="flex flex-col gap-3">
                <p className="text-sm text-muted">
                  Connect Gmail or Outlook and Famfare will find school, sports and party dates in your email for you to
                  approve.
                </p>
                <Link href="/family#connected-accounts" className={buttonClass("secondary", "sm")}>
                  Connect email
                </Link>
              </Card>
            ) : suggestions && suggestions.length > 0 ? (
              <ul className="flex flex-col gap-3">
                {suggestions.map((s) => (
                  <SuggestionCard
                    key={s.id}
                    members={ctx.members}
                    suggestion={{
                      id: s.id,
                      title: s.title,
                      when: `${formatDay(localDate(s.starts_at, timezone), "long")} · ${timeLabel(s, timezone)}`,
                      location: s.location,
                      description: s.description,
                      memberIds: s.member_ids,
                      source: sourceLabel(s.email_from, s.email_subject),
                    }}
                  />
                ))}
              </ul>
            ) : (
              <Card className="text-sm text-muted">
                No suggestions right now. Famfare checks your email every few hours; only you see what it finds.
              </Card>
            )}
            <FeedsCard
              members={ctx.members}
              feeds={(calendarFeeds ?? []).map((f) => ({
                id: f.id,
                name: f.name,
                memberIds: f.default_member_ids,
                error: f.last_error ? "Couldn't sync lately; we'll keep trying." : null,
                status: f.last_synced_at
                  ? `Synced ${new Date(f.last_synced_at).toLocaleString("en-US", { timeZone: timezone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
                  : "Not synced yet",
              }))}
            />
            <FeedLinkCard status={feedStatus(feed, timezone)} />
          </aside>
        )}
      </div>
    </>
  );
}
