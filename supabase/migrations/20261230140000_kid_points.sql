-- Kids help cook and earn points. A kid asks to help make a meal on the plan;
-- a parent approves, then confirms they cooked it. Points come from database
-- triggers, never from the app, so they can't be faked or farmed:
--   vote     5  once per kid per ballot week (voting at all, not per pick)
--   rating   2  per meal rated
--   restock  3  saying "we're out" in Our Stuff, once per item per day
--   cooking 20  per meal a parent confirms they helped cook
-- Keep src/lib/kid-points.ts POINTS in step. Addition to docs/DATABASE.md.

-- ---------------------------------------------------------------------------
-- cook_requests
-- ---------------------------------------------------------------------------
create table public.cook_requests (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  meal_plan_entry_id   uuid not null references public.meal_plan_entries (id) on delete cascade,
  member_id            uuid not null,
  note                 text check (length(note) <= 200),
  -- pending -> approved -> cooked, or declined / not_cooked
  status               text not null default 'pending'
                       check (status in ('pending', 'approved', 'declined', 'cooked', 'not_cooked')),
  decided_by_member_id uuid,
  decided_at           timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (meal_plan_entry_id, member_id),
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create index cook_requests_family_status_idx on public.cook_requests (family_id, status);

create trigger cook_requests_updated_at before update on public.cook_requests
  for each row execute function private.set_updated_at();

-- A kid in this family, asking about one of the family's meals from today on
create function private.can_request_cook(p_entry_id uuid, p_member_id uuid, p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members m
    where m.id = p_member_id and m.family_id = p_family_id and m.role = 'child' and m.archived_at is null
  ) and exists (
    select 1
    from public.meal_plan_entries e
    join public.families f on f.id = e.family_id
    where e.id = p_entry_id and e.family_id = p_family_id
      and e.plan_date >= (now() at time zone f.timezone)::date
  )
$$;
grant execute on function private.can_request_cook(uuid, uuid, uuid) to authenticated;

alter table public.cook_requests enable row level security;

-- The family sees requests. A kid (on a parent's device) asks and can take a
-- pending ask back; parents decide.
create policy cook_requests_read on public.cook_requests for select to authenticated
  using (private.is_family_member(family_id));
create policy cook_requests_insert on public.cook_requests for insert to authenticated
  with check (
    status = 'pending'
    and private.can_vote_as(member_id, family_id)
    and private.can_request_cook(meal_plan_entry_id, member_id, family_id)
  );
create policy cook_requests_delete on public.cook_requests for delete to authenticated
  using (status = 'pending' and private.can_vote_as(member_id, family_id));
create policy cook_requests_parent_update on public.cook_requests for update to authenticated
  using (private.is_family_parent(family_id))
  with check (private.is_family_parent(family_id));
revoke update on public.cook_requests from anon, authenticated;
grant update (status, decided_by_member_id, decided_at) on public.cook_requests to authenticated;

-- ---------------------------------------------------------------------------
-- kid_points: the ledger. Written only by the triggers below.
-- ---------------------------------------------------------------------------
create table public.kid_points (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families (id) on delete cascade,
  member_id  uuid not null,
  kind       text not null check (kind in ('vote', 'rating', 'restock', 'cooking')),
  points     int not null check (points > 0),
  -- What earned it (a week, a rating, an item and day, a cook request);
  -- unique per kid and kind, so nothing pays twice
  source_key text not null,
  label      text not null,
  created_at timestamptz not null default now(),
  unique (member_id, kind, source_key),
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create index kid_points_family_member_idx on public.kid_points (family_id, member_id, created_at desc);

alter table public.kid_points enable row level security;
create policy kid_points_read on public.kid_points for select to authenticated
  using (private.is_family_member(family_id));
revoke insert, update, delete on public.kid_points from anon, authenticated;

create function private.is_child(p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.family_members where id = p_member_id and role = 'child')
$$;

create function private.award_points(p_family_id uuid, p_member_id uuid, p_kind text, p_points int, p_source text, p_label text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.kid_points (family_id, member_id, kind, points, source_key, label)
  select p_family_id, p_member_id, p_kind, p_points, p_source, left(p_label, 120)
  where private.is_child(p_member_id)
  on conflict (member_id, kind, source_key) do nothing
$$;

create function private.revoke_points(p_member_id uuid, p_kind text, p_source text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.kid_points where member_id = p_member_id and kind = p_kind and source_key = p_source
$$;

-- Voting: 5 points the first time a kid votes in a week; taken back if they
-- remove every vote that week
create function private.points_for_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.award_points(new.family_id, new.member_id, 'vote', 5, new.meal_week_id::text, 'Voted on the weekly menu');
    return new;
  end if;
  if not exists (select 1 from public.meal_votes where meal_week_id = old.meal_week_id and member_id = old.member_id) then
    perform private.revoke_points(old.member_id, 'vote', old.meal_week_id::text);
  end if;
  return old;
end $$;

create trigger meal_votes_points after insert or delete on public.meal_votes
  for each row execute function private.points_for_vote();

-- Rating: 2 points per meal rated (changing the stars doesn't pay again)
create function private.points_for_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  if tg_op = 'INSERT' then
    select title into v_title from public.recipes where id = new.recipe_id;
    perform private.award_points(new.family_id, new.member_id, 'rating', 2, new.meal_plan_entry_id::text,
      'Rated ' || coalesce(v_title, 'a meal'));
    return new;
  end if;
  perform private.revoke_points(old.member_id, 'rating', old.meal_plan_entry_id::text);
  return old;
end $$;

create trigger meal_ratings_points after insert or delete on public.meal_ratings
  for each row execute function private.points_for_rating();

-- "We're out": 3 points when a kid flags an item, once per item per day
create function private.points_for_restock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.needed_at is not null and old.needed_at is null and new.needed_by_member_id is not null then
    perform private.award_points(new.family_id, new.needed_by_member_id, 'restock', 3,
      new.id::text || ':' || (new.needed_at at time zone 'UTC')::date::text,
      'Said we''re out of ' || new.name);
  end if;
  return new;
end $$;

create trigger household_items_points after update of needed_at on public.household_items
  for each row execute function private.points_for_restock();

-- Cooking: 20 points when a parent confirms; taken back if they change their mind
create function private.points_for_cooking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  if new.status = 'cooked' and old.status is distinct from 'cooked' then
    select coalesce(r.title, e.custom_label) into v_title
    from public.meal_plan_entries e left join public.recipes r on r.id = e.recipe_id
    where e.id = new.meal_plan_entry_id;
    perform private.award_points(new.family_id, new.member_id, 'cooking', 20, new.id::text,
      'Helped cook ' || coalesce(v_title, 'a meal'));
  elsif old.status = 'cooked' and new.status <> 'cooked' then
    perform private.revoke_points(new.member_id, 'cooking', new.id::text);
  end if;
  return new;
end $$;

create trigger cook_requests_points after update of status on public.cook_requests
  for each row execute function private.points_for_cooking();

-- The helpers are for triggers, not for calling over the API
revoke execute on function
  private.award_points(uuid, uuid, text, int, text, text),
  private.revoke_points(uuid, text, text),
  private.points_for_vote(),
  private.points_for_rating(),
  private.points_for_restock(),
  private.points_for_cooking()
from public, anon, authenticated;
grant execute on function private.is_child(uuid) to authenticated;
