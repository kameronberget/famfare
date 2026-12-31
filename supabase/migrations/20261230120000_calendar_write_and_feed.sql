-- Events added by hand can also go to a parent's own Google or Outlook
-- calendars, and each family gets one private .ics feed for apps such as
-- Skylight. Addition to docs/DATABASE.md.

-- Whether Famfare may add events to this calendar (owner or editor access)
alter table public.calendar_sources add column can_write boolean not null default false;

-- ---------------------------------------------------------------------------
-- calendar_event_copies: where a Famfare event was also added. Lets removal
-- reach the copies, and keeps a shared calendar from syncing a copy back in
-- as a second event. Server-only.
-- ---------------------------------------------------------------------------
create table public.calendar_event_copies (
  id                 uuid primary key default gen_random_uuid(),
  family_id          uuid not null references public.families (id) on delete cascade,
  calendar_event_id  uuid not null references public.calendar_events (id) on delete cascade,
  calendar_source_id uuid not null references public.calendar_sources (id) on delete cascade,
  external_event_id  text not null,
  created_at         timestamptz not null default now(),
  unique (calendar_source_id, external_event_id)
);
create index calendar_event_copies_event_idx on public.calendar_event_copies (calendar_event_id);

alter table public.calendar_event_copies enable row level security;
revoke all on public.calendar_event_copies from anon, authenticated;

-- ---------------------------------------------------------------------------
-- calendar_feeds: the family's private .ics subscription link. Only the hash
-- of the token is stored; the link is shown once, and a new one replaces it.
-- ---------------------------------------------------------------------------
create table public.calendar_feeds (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  token_hash           text not null unique,
  created_by_member_id uuid,
  created_at           timestamptz not null default now(),
  revoked_at           timestamptz,
  last_fetched_at      timestamptz
);
-- One live feed per family
create unique index calendar_feeds_one_active_idx on public.calendar_feeds (family_id) where revoked_at is null;

alter table public.calendar_feeds enable row level security;

-- Parents see whether a feed exists and when it was last read; they create or
-- turn it off through the functions below. The feed route reads it as the server.
create policy calendar_feeds_parent_read on public.calendar_feeds for select to authenticated
  using (private.is_family_parent(family_id));
revoke insert, update, delete on public.calendar_feeds from anon, authenticated;

-- Makes a new feed link, turning off the old one. Returns the raw token once.
create function public.create_calendar_feed(p_family_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_token text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
begin
  select id into v_member_id from public.family_members
  where family_id = p_family_id and user_id = auth.uid() and role = 'parent' and archived_at is null;
  if v_member_id is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  update public.calendar_feeds set revoked_at = now() where family_id = p_family_id and revoked_at is null;
  insert into public.calendar_feeds (family_id, token_hash, created_by_member_id)
  values (p_family_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_member_id);
  return v_token;
end;
$$;

create function public.revoke_calendar_feed(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_family_parent(p_family_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.calendar_feeds set revoked_at = now() where family_id = p_family_id and revoked_at is null;
end;
$$;

revoke execute on function public.create_calendar_feed(uuid) from public, anon;
revoke execute on function public.revoke_calendar_feed(uuid) from public, anon;
grant execute on function public.create_calendar_feed(uuid), public.revoke_calendar_feed(uuid) to authenticated;
