-- Phase 2: the family calendar, fed by parents' email (AI suggestions a parent
-- approves) and their own calendars (synced). Addition to docs/DATABASE.md.
--
-- calendar_sources  one row per calendar a parent shares from a connected account
-- calendar_events   what the family calendar shows
-- email_scan_log    which emails were already read, so each is read once
-- event_suggestions events found in a parent's email, waiting for that parent

-- ---------------------------------------------------------------------------
-- calendar_sources: a parent's Google or Outlook calendar and how it's shared
-- ---------------------------------------------------------------------------
create table public.calendar_sources (
  id                    uuid primary key default gen_random_uuid(),
  family_id             uuid not null references public.families (id) on delete cascade,
  owner_member_id       uuid not null,
  user_id               uuid not null references auth.users (id) on delete cascade,
  connected_account_id  uuid not null references public.connected_accounts (id) on delete cascade,
  external_calendar_id  text not null,
  name                  text not null,
  color                 text,
  -- details: the family sees titles and places; busy: only "busy" blocks; off: not synced
  share_mode            text not null default 'off' check (share_mode in ('details', 'busy', 'off')),
  last_synced_at        timestamptz,
  last_error            text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (connected_account_id, external_calendar_id),
  foreign key (owner_member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create index calendar_sources_family_idx on public.calendar_sources (family_id);

create trigger calendar_sources_updated_at before update on public.calendar_sources
  for each row execute function private.set_updated_at();

alter table public.calendar_sources enable row level security;

-- Owners list their calendars and choose how each is shared; the server
-- discovers calendars and syncs them with the service role.
create policy calendar_sources_own_read on public.calendar_sources for select to authenticated
  using (user_id = (select auth.uid()));
create policy calendar_sources_own_update on public.calendar_sources for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.calendar_sources from anon, authenticated;
grant update (share_mode) on public.calendar_sources to authenticated;

-- ---------------------------------------------------------------------------
-- calendar_events: the family calendar
-- ---------------------------------------------------------------------------
create table public.calendar_events (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  -- manual: added in Famfare; email: an approved suggestion; calendar: synced
  source               text not null default 'manual' check (source in ('manual', 'email', 'calendar')),
  calendar_source_id   uuid references public.calendar_sources (id) on delete cascade,
  external_uid         text,
  title                text not null check (length(title) between 1 and 200),
  description          text,
  location             text,
  starts_at            timestamptz not null,
  ends_at              timestamptz,
  -- All-day events start at local midnight; ends_at is the exclusive end
  all_day              boolean not null default false,
  member_ids           uuid[] not null default '{}',
  event_type           text not null default 'other'
                       check (event_type in ('school', 'sports', 'party', 'appointment', 'activity', 'work', 'other')),
  visibility           text not null default 'family' check (visibility in ('family', 'parents_only')),
  created_by_member_id uuid,
  cancelled_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  check ((source = 'calendar') = (calendar_source_id is not null)),
  unique (calendar_source_id, external_uid)
);
create index calendar_events_family_time_idx on public.calendar_events (family_id, starts_at);

create trigger calendar_events_updated_at before update on public.calendar_events
  for each row execute function private.set_updated_at();

alter table public.calendar_events enable row level security;

-- Everyone in the family sees family events; parents also see parents-only ones.
-- Parents add and edit events by hand; synced events are written by the server.
create policy calendar_events_read on public.calendar_events for select to authenticated
  using (
    private.is_family_parent(family_id)
    or (visibility = 'family' and private.is_family_member(family_id))
  );
create policy calendar_events_parent_insert on public.calendar_events for insert to authenticated
  with check (private.is_family_parent(family_id) and source in ('manual', 'email'));
create policy calendar_events_parent_update on public.calendar_events for update to authenticated
  using (private.is_family_parent(family_id) and source in ('manual', 'email'))
  with check (private.is_family_parent(family_id) and source in ('manual', 'email'));
create policy calendar_events_parent_delete on public.calendar_events for delete to authenticated
  using (private.is_family_parent(family_id) and source in ('manual', 'email'));

-- ---------------------------------------------------------------------------
-- email_scan_log: one row per email read. No body is kept.
-- ---------------------------------------------------------------------------
create table public.email_scan_log (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  connected_account_id uuid not null references public.connected_accounts (id) on delete cascade,
  external_message_id  text not null,
  received_at          timestamptz,
  -- events: suggestions were made; none: nothing to suggest; failed: will retry
  outcome              text not null check (outcome in ('events', 'none', 'failed')),
  model                text,
  scanned_at           timestamptz not null default now(),
  unique (connected_account_id, external_message_id)
);

-- Server-only bookkeeping
alter table public.email_scan_log enable row level security;
revoke all on public.email_scan_log from anon, authenticated;

alter table public.connected_accounts add column mail_scanned_at timestamptz;

-- ---------------------------------------------------------------------------
-- event_suggestions: found in a parent's mailbox, private to that parent
-- ---------------------------------------------------------------------------
create table public.event_suggestions (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  user_id              uuid not null references auth.users (id) on delete cascade,
  connected_account_id uuid not null references public.connected_accounts (id) on delete cascade,
  title                text not null,
  description          text,
  location             text,
  starts_at            timestamptz not null,
  ends_at              timestamptz,
  all_day              boolean not null default false,
  member_ids           uuid[] not null default '{}',
  event_type           text not null default 'other'
                       check (event_type in ('school', 'sports', 'party', 'appointment', 'activity', 'work', 'other')),
  -- Where it came from, so the parent can judge it
  email_subject        text,
  email_from           text,
  email_received_at    timestamptz,
  status               text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed')),
  calendar_event_id    uuid references public.calendar_events (id) on delete set null,
  decided_at           timestamptz,
  created_at           timestamptz not null default now()
);
create index event_suggestions_user_pending_idx on public.event_suggestions (user_id) where status = 'pending';

alter table public.event_suggestions enable row level security;

create policy event_suggestions_own_read on public.event_suggestions for select to authenticated
  using (user_id = (select auth.uid()));
create policy event_suggestions_own_update on public.event_suggestions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.event_suggestions from anon, authenticated;
grant update (status, calendar_event_id, decided_at) on public.event_suggestions to authenticated;
