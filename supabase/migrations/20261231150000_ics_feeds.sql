-- Calendar feeds (iCal / .ics links) from team and school apps such as
-- TeamReach, TeamSnap or GameChanger. A feed is a calendar source with a link
-- instead of a connected Google/Outlook account. Addition to docs/DATABASE.md.

alter table public.calendar_sources alter column connected_account_id drop not null;

-- The feed's address. Feed links usually work without signing in, so they're
-- private: only the parent who added the feed can read it.
alter table public.calendar_sources add column ics_url text;
-- Who the feed is for (e.g. the kid on the team) and what kind of events it has
alter table public.calendar_sources add column default_member_ids uuid[] not null default '{}';
alter table public.calendar_sources add column default_event_type text not null default 'other'
  check (default_event_type in ('school', 'sports', 'party', 'appointment', 'activity', 'work', 'other'));

-- Every source is either a connected account's calendar or a feed
alter table public.calendar_sources add constraint calendar_sources_account_or_feed
  check ((connected_account_id is not null) <> (ics_url is not null));

create unique index calendar_sources_feed_uq on public.calendar_sources (family_id, ics_url) where ics_url is not null;
