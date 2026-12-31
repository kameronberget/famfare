-- Famfare Phase 1 schema, following docs/DATABASE.md.
--
-- Deliberate additions to the blueprint (see docs/DATABASE.md "Open Decisions"):
--   * meal_week_options: the parent-picked ballot for each slot (voting decision #2).
--   * family_members.pin_hash is never readable or writable through the API; PINs go
--     through set_member_pin / verify_member_pin.
--   * A parent can cast votes for a child on a shared family device.
--   * RPCs for creating families, invites, joining and leaving, so multi-row changes
--     stay atomic and invite codes are hashed inside the database.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ===========================================================================
-- Identity, access & billing
-- ===========================================================================

create table public.families (
  id                uuid primary key default gen_random_uuid(),
  name              text not null check (length(trim(name)) between 1 and 80),
  owner_user_id     uuid not null references auth.users (id),
  timezone          text not null default 'America/Chicago',
  week_starts_on    smallint not null default 0 check (week_starts_on between 0 and 6),
  intake_email_slug text unique,                -- reserved for Phase 3 AI intake
  settings          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  archived_at       timestamptz
);

create table public.family_members (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  user_id      uuid references auth.users (id) on delete set null,   -- NULL for children
  role         text not null check (role in ('parent', 'child', 'guest')),
  display_name text not null check (length(trim(display_name)) between 1 and 40),
  -- Image URL, or "emoji:<key>" for the built-in avatar set
  avatar_url   text,
  color        text,
  birth_year   smallint,
  pin_hash     text,                                                -- hashed child PIN only
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  archived_at  timestamptz,
  unique (id, family_id)                                            -- target for composite FKs
);
create unique index family_members_user_family_uq on public.family_members (user_id, family_id) where user_id is not null;
create index family_members_family_idx on public.family_members (family_id) where archived_at is null;
create index family_members_user_idx on public.family_members (user_id) where user_id is not null;

create table public.family_invites (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid references public.families (id) on delete cascade,
  kind                 text not null default 'family_join' check (kind in ('family_join', 'founding_family')),
  code_hash            text not null unique,    -- SHA-256 of the invite code; the code only lives in the link
  invited_email        text,
  role                 text not null default 'child' check (role in ('parent', 'child', 'guest')),
  created_by_member_id uuid,
  grants_plan          text check (grants_plan in ('free', 'pro', 'founding_free_for_life')),
  max_uses             int not null default 1,
  use_count            int not null default 0,
  expires_at           timestamptz,
  accepted_at          timestamptz,
  revoked_at           timestamptz,
  created_at           timestamptz not null default now(),
  check (kind = 'founding_family' or family_id is not null),
  foreign key (created_by_member_id, family_id) references public.family_members (id, family_id)
);
create index family_invites_family_idx on public.family_invites (family_id);

create table public.subscriptions (
  id                            uuid primary key default gen_random_uuid(),
  family_id                     uuid not null unique references public.families (id) on delete cascade,
  plan                          text not null default 'free' check (plan in ('free', 'pro', 'founding_free_for_life')),
  status                        text not null default 'active' check (status in ('active', 'trialing', 'past_due', 'canceled')),
  billing_interval              text check (billing_interval in ('month', 'year')),
  monthly_grocer_run_limit      int not null default 0,
  grocer_runs_used_this_period  int not null default 0,
  period_started_at             timestamptz not null default now(),
  stripe_customer_id            text unique,
  stripe_subscription_id        text unique,
  current_period_end            timestamptz,
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now()
);

-- ===========================================================================
-- Meal library & normalization
-- ===========================================================================

create table public.recipes (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  title                text not null check (length(trim(title)) between 1 and 120),
  description          text,
  servings             numeric(6, 2) check (servings > 0),
  prep_minutes         int check (prep_minutes >= 0),
  cook_minutes         int check (cook_minutes >= 0),
  instructions         jsonb not null default '[]'::jsonb,   -- [{ step, text }]
  meal_slots           text[] not null default '{}'
                       check (meal_slots <@ array['breakfast', 'lunch', 'dinner', 'snack']),
  tags                 text[] not null default '{}',
  image_url            text,                                 -- Storage path in recipe-photos, or a source URL
  source_type          text not null default 'manual' check (source_type in ('manual', 'url', 'photo', 'import')),
  source_url           text,
  source_name          text,
  raw_extract_json     jsonb,                                -- untouched AI output + model/prompt version
  extraction_status    text not null default 'done' check (extraction_status in ('pending', 'done', 'needs_review', 'failed')),
  created_by_member_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  archived_at          timestamptz,
  unique (id, family_id),
  foreign key (created_by_member_id, family_id) references public.family_members (id, family_id)
);
create index recipes_family_active_idx on public.recipes (family_id) where archived_at is null;

-- Global dictionary (no family_id)
create table public.canonical_ingredients (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  aliases           text[] not null default '{}',
  category          text,
  default_unit      text,
  default_unit_kind text check (default_unit_kind in ('count', 'mass', 'volume')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index canonical_ingredients_aliases_idx on public.canonical_ingredients using gin (aliases);

create table public.recipe_ingredients (
  id                      uuid primary key default gen_random_uuid(),
  family_id               uuid not null references public.families (id) on delete cascade,
  recipe_id               uuid not null,
  canonical_ingredient_id uuid references public.canonical_ingredients (id),
  raw_text                text not null,
  quantity                numeric(10, 3),
  unit                    text,
  unit_kind               text check (unit_kind in ('count', 'mass', 'volume')),
  quantity_base           numeric(12, 3),        -- grams or ml, for clean summation
  preparation             text,
  is_optional             boolean not null default false,
  sort_order              int not null default 0,
  foreign key (recipe_id, family_id) references public.recipes (id, family_id) on delete cascade
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (family_id, recipe_id, sort_order);
create index recipe_ingredients_canonical_idx on public.recipe_ingredients (canonical_ingredient_id);

-- ===========================================================================
-- Weekly voting & meal plan
-- ===========================================================================

create table public.meal_weeks (
  id                     uuid primary key default gen_random_uuid(),
  family_id              uuid not null references public.families (id) on delete cascade,
  week_start             date not null,
  status                 text not null default 'draft' check (status in ('draft', 'voting', 'planned', 'locked')),
  voting_opens_at        timestamptz,
  voting_closes_at       timestamptz,
  finalized_at           timestamptz,
  finalized_by_member_id uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (family_id, week_start),
  unique (id, family_id),
  foreign key (finalized_by_member_id, family_id) references public.family_members (id, family_id)
);

-- Addition to the blueprint: the meals a parent puts on the ballot for each slot.
create table public.meal_week_options (
  id                 uuid primary key default gen_random_uuid(),
  family_id          uuid not null references public.families (id) on delete cascade,
  meal_week_id       uuid not null,
  recipe_id          uuid not null,
  meal_slot          text not null check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  vetoed_at          timestamptz,               -- parent veto, e.g. an allergy
  veto_reason        text,
  added_by_member_id uuid,
  created_at         timestamptz not null default now(),
  unique (meal_week_id, recipe_id, meal_slot),
  foreign key (meal_week_id, family_id) references public.meal_weeks (id, family_id) on delete cascade,
  foreign key (recipe_id, family_id) references public.recipes (id, family_id),
  foreign key (added_by_member_id, family_id) references public.family_members (id, family_id)
);
create index meal_week_options_week_idx on public.meal_week_options (family_id, meal_week_id, meal_slot);

create table public.meal_votes (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  meal_week_id uuid not null,
  recipe_id    uuid not null,
  member_id    uuid not null,
  meal_slot    text not null check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  day_of_week  smallint check (day_of_week between 0 and 6),   -- NULL = slot-level vote
  rank         smallint not null default 1,
  created_at   timestamptz not null default now(),
  foreign key (meal_week_id, family_id) references public.meal_weeks (id, family_id) on delete cascade,
  foreign key (recipe_id, family_id)    references public.recipes (id, family_id),
  foreign key (member_id, family_id)    references public.family_members (id, family_id)
);
create unique index meal_votes_one_per_member_uq
  on public.meal_votes (meal_week_id, member_id, recipe_id, meal_slot, coalesce(day_of_week, -1));
create index meal_votes_tally_idx on public.meal_votes (family_id, meal_week_id, meal_slot, recipe_id);

create table public.meal_plan_entries (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  meal_week_id         uuid not null,
  plan_date            date not null,
  meal_slot            text not null check (meal_slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id            uuid,
  custom_label         text,
  servings             numeric(6, 2),
  vote_count           int,
  chosen_by_member_id  uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (recipe_id is not null or custom_label is not null),
  foreign key (meal_week_id, family_id) references public.meal_weeks (id, family_id) on delete cascade,
  foreign key (recipe_id, family_id)    references public.recipes (id, family_id),
  foreign key (chosen_by_member_id, family_id) references public.family_members (id, family_id)
);
create unique index meal_plan_entries_slot_uq
  on public.meal_plan_entries (meal_week_id, plan_date, meal_slot, coalesce(recipe_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index meal_plan_entries_family_date_idx on public.meal_plan_entries (family_id, plan_date);

-- ===========================================================================
-- Shopping lists & grocery automation
-- ===========================================================================

create table public.shopping_lists (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  meal_week_id         uuid,
  name                 text not null,
  status               text not null default 'draft' check (status in ('draft', 'active', 'ordered', 'archived')),
  created_by_member_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  archived_at          timestamptz,
  unique (id, family_id),
  foreign key (meal_week_id, family_id) references public.meal_weeks (id, family_id),
  foreign key (created_by_member_id, family_id) references public.family_members (id, family_id)
);
create index shopping_lists_family_idx on public.shopping_lists (family_id, created_at desc);

create table public.grocer_connections (
  id                       uuid primary key default gen_random_uuid(),
  family_id                uuid not null references public.families (id) on delete cascade,
  provider                 text not null check (provider in ('instacart', 'cub_foods', 'target', 'coborns', 'walmart', 'kroger')),
  connection_method        text not null check (connection_method in ('api', 'affiliate_link', 'browser_agent')),
  browserbase_context_ref  text,     -- Vault secret id, never a password
  oauth_token_ref          text,     -- Vault secret id
  store_location_id        text,
  status                   text not null default 'connected' check (status in ('connected', 'needs_reauth', 'disconnected')),
  connected_by_member_id   uuid,
  last_used_at             timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (id, family_id),
  unique (family_id, provider),
  foreign key (connected_by_member_id, family_id) references public.family_members (id, family_id)
);

create table public.store_product_cache (
  id                      uuid primary key default gen_random_uuid(),
  family_id               uuid not null references public.families (id) on delete cascade,
  provider                text not null check (provider in ('instacart', 'cub_foods', 'target', 'coborns', 'walmart', 'kroger')),
  canonical_ingredient_id uuid references public.canonical_ingredients (id),
  upc                     text,                 -- reserved for Phase 2 household items
  product_name            text not null,
  product_url             text,
  sku                     text,
  package_size            text,
  last_price_cents        int,
  match_confidence        numeric(4, 3),
  last_verified_at        timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (id, family_id),
  check (canonical_ingredient_id is not null or upc is not null)
);
create unique index store_product_cache_ingredient_uq
  on public.store_product_cache (family_id, provider, canonical_ingredient_id) where canonical_ingredient_id is not null;
create unique index store_product_cache_upc_uq
  on public.store_product_cache (family_id, provider, upc) where upc is not null;

create table public.shopping_list_items (
  id                               uuid primary key default gen_random_uuid(),
  family_id                        uuid not null references public.families (id) on delete cascade,
  shopping_list_id                 uuid not null,
  canonical_ingredient_id          uuid references public.canonical_ingredients (id),
  display_name                     text not null,
  quantity                         numeric(10, 3),
  unit                             text,
  category                         text,
  already_have                     boolean not null default false,   -- pantry toggle
  is_checked                       boolean not null default false,
  source_recipe_ids                uuid[] not null default '{}',
  preferred_store_product_cache_id uuid,
  added_by_member_id               uuid,
  notes                            text,
  created_at                       timestamptz not null default now(),
  updated_at                       timestamptz not null default now(),
  foreign key (shopping_list_id, family_id) references public.shopping_lists (id, family_id) on delete cascade,
  foreign key (preferred_store_product_cache_id, family_id) references public.store_product_cache (id, family_id),
  foreign key (added_by_member_id, family_id) references public.family_members (id, family_id)
);
create index shopping_list_items_list_idx on public.shopping_list_items (family_id, shopping_list_id, category);

create table public.grocery_order_runs (
  id                     uuid primary key default gen_random_uuid(),
  family_id              uuid not null references public.families (id) on delete cascade,
  shopping_list_id       uuid not null,
  grocer_connection_id   uuid,
  requested_by_member_id uuid,
  status                 text not null default 'queued'
                         check (status in ('queued', 'running', 'awaiting_parent_checkout', 'completed', 'failed')),
  instacart_list_url     text,
  live_view_url          text,
  browserbase_session_id text,
  items_total            int,
  items_added            int,
  substitutions          jsonb not null default '[]'::jsonb,
  browser_minutes        numeric(8, 2),
  llm_tokens_used        int,
  estimated_cost_cents   int,
  error_message          text,
  queued_at              timestamptz not null default now(),
  started_at             timestamptz,
  finished_at            timestamptz,
  foreign key (shopping_list_id, family_id) references public.shopping_lists (id, family_id),
  foreign key (grocer_connection_id, family_id) references public.grocer_connections (id, family_id),
  foreign key (requested_by_member_id, family_id) references public.family_members (id, family_id)
);
create index grocery_order_runs_family_idx on public.grocery_order_runs (family_id, queued_at desc);
create index grocery_order_runs_queue_idx on public.grocery_order_runs (status, queued_at) where status = 'queued';

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array[
    'families', 'family_members', 'subscriptions', 'recipes', 'canonical_ingredients',
    'meal_weeks', 'meal_plan_entries', 'shopping_lists', 'shopping_list_items',
    'grocer_connections', 'store_product_cache'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_updated_at', t);
  end loop;
end;
$$;

-- ===========================================================================
-- RLS helpers (private schema: not exposed through the API)
-- ===========================================================================

-- Members linked to an auth user, plus child device sessions whose JWT carries
-- member_id in app_metadata (reserved; app_metadata is only settable server-side).
create function private.current_member_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.family_members m
  where m.archived_at is null
    and (m.user_id = (select auth.uid())
         or m.id = nullif((select auth.jwt()) -> 'app_metadata' ->> 'member_id', '')::uuid)
$$;

create function private.is_family_member(fid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.id in (select private.current_member_ids())
  )
$$;

create function private.is_family_parent(fid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.role = 'parent'
      and m.id in (select private.current_member_ids())
  )
$$;

-- The caller may vote as this member: it is one of their own member rows, or
-- they are a parent voting for an active child in the same family.
create function private.can_vote_as(p_member_id uuid, p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member_id in (select private.current_member_ids())
    or exists (
      select 1 from public.family_members m
      where m.id = p_member_id and m.family_id = p_family_id
        and m.role = 'child' and m.archived_at is null
        and private.is_family_parent(p_family_id)
    )
$$;

-- Voting is open for this week, and the recipe is an un-vetoed option for the slot.
create function private.is_open_option(p_meal_week_id uuid, p_recipe_id uuid, p_meal_slot text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.meal_weeks w
    join public.meal_week_options o
      on o.meal_week_id = w.id and o.recipe_id = p_recipe_id and o.meal_slot = p_meal_slot
    where w.id = p_meal_week_id
      and w.status = 'voting'
      and (w.voting_closes_at is null or w.voting_closes_at > now())
      and o.vetoed_at is null
  )
$$;

-- Folder name -> uuid, or null when it is not a uuid (so bad storage paths fail closed)
create function private.try_uuid(p_text text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then p_text::uuid
  end
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ===========================================================================
-- Row level security
-- ===========================================================================

alter table public.families              enable row level security;
alter table public.family_members        enable row level security;
alter table public.family_invites        enable row level security;
alter table public.subscriptions         enable row level security;
alter table public.recipes               enable row level security;
alter table public.canonical_ingredients enable row level security;
alter table public.recipe_ingredients    enable row level security;
alter table public.meal_weeks            enable row level security;
alter table public.meal_week_options     enable row level security;
alter table public.meal_votes            enable row level security;
alter table public.meal_plan_entries     enable row level security;
alter table public.shopping_lists        enable row level security;
alter table public.shopping_list_items   enable row level security;
alter table public.grocer_connections    enable row level security;
alter table public.store_product_cache   enable row level security;
alter table public.grocery_order_runs    enable row level security;

-- Families: created through create_family()
create policy families_read on public.families for select to authenticated
  using (private.is_family_member(id));
create policy families_parent_update on public.families for update to authenticated
  using (private.is_family_parent(id)) with check (private.is_family_parent(id));
create policy families_parent_delete on public.families for delete to authenticated
  using (private.is_family_parent(id));

-- Members: parents add children and guests directly; parents join through RPCs.
-- Parents edit children, guests and their own row. Nobody archives a parent with
-- a plain update; leaving goes through leave_family().
create policy members_read on public.family_members for select to authenticated
  using (private.is_family_member(family_id));
create policy members_parent_insert on public.family_members for insert to authenticated
  with check (role in ('child', 'guest') and user_id is null and private.is_family_parent(family_id));
create policy members_parent_update on public.family_members for update to authenticated
  using (private.is_family_parent(family_id) and (role <> 'parent' or user_id = (select auth.uid())))
  with check (
    private.is_family_parent(family_id)
    and (role <> 'parent' or (user_id = (select auth.uid()) and archived_at is null))
  );

-- Invites: parents manage; joining goes through accept_family_invite()
create policy invites_parent_all on public.family_invites for all to authenticated
  using (family_id is not null and private.is_family_parent(family_id))
  with check (family_id is not null and private.is_family_parent(family_id));

-- Subscriptions: written only by the Stripe webhook through the service role
create policy subscriptions_parent_read on public.subscriptions for select to authenticated
  using (private.is_family_parent(family_id));

create policy canonical_read on public.canonical_ingredients for select to authenticated using (true);

-- Members read, parents write
do $$
declare t text;
begin
  foreach t in array array[
    'recipes', 'recipe_ingredients', 'meal_weeks', 'meal_week_options', 'meal_plan_entries',
    'shopping_lists', 'shopping_list_items', 'store_product_cache'
  ] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_family_member(family_id))',
      t || '_read', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id))',
      t || '_parent_write', t);
  end loop;
end;
$$;

-- Votes: everyone in the family reads; members add and remove their own votes
-- (or a parent for a child) on open, un-vetoed options. Parents can clear any vote.
create policy votes_read on public.meal_votes for select to authenticated
  using (private.is_family_member(family_id));
create policy votes_insert_own on public.meal_votes for insert to authenticated
  with check (
    private.is_family_member(family_id)
    and private.can_vote_as(member_id, family_id)
    and day_of_week is null
    and private.is_open_option(meal_week_id, recipe_id, meal_slot)
  );
create policy votes_delete_own on public.meal_votes for delete to authenticated
  using (
    private.is_family_parent(family_id)
    or (private.can_vote_as(member_id, family_id)
        and private.is_open_option(meal_week_id, recipe_id, meal_slot))
  );

-- Parent-only: grocer connections and their secret references
create policy grocer_parent_all on public.grocer_connections for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

-- Runs: status updates come from the worker (service role)
create policy runs_read on public.grocery_order_runs for select to authenticated
  using (private.is_family_member(family_id));
create policy runs_parent_insert on public.grocery_order_runs for insert to authenticated
  with check (private.is_family_parent(family_id));

-- ---------------------------------------------------------------------------
-- Column privileges
-- ---------------------------------------------------------------------------

-- family_members: pin_hash is never readable or writable through the API, and
-- identity columns (family, login, role) can't be changed with a plain update.
-- When adding a column to family_members, add it to these grants.
revoke select, insert, update on public.family_members from anon, authenticated;
grant select (id, family_id, user_id, role, display_name, avatar_url, color, birth_year,
              created_at, updated_at, archived_at)
  on public.family_members to authenticated;
grant insert (family_id, role, display_name, avatar_url, color, birth_year)
  on public.family_members to authenticated;
grant update (display_name, avatar_url, color, birth_year, archived_at)
  on public.family_members to authenticated;

revoke update on public.families from anon, authenticated;
grant update (name, timezone, week_starts_on, settings) on public.families to authenticated;

-- Invites are created by create_family_invite(); parents may only revoke them
revoke insert, update on public.family_invites from anon, authenticated;
grant update (revoked_at) on public.family_invites to authenticated;

-- ===========================================================================
-- Views
-- ===========================================================================

-- Vote totals per ballot option (security_invoker: the caller's RLS applies)
create view public.meal_week_option_tallies
with (security_invoker = true)
as
select
  o.id as option_id,
  o.family_id,
  o.meal_week_id,
  o.recipe_id,
  o.meal_slot,
  o.vetoed_at,
  o.veto_reason,
  count(v.id)::int as vote_count,
  coalesce(array_agg(v.member_id) filter (where v.id is not null), '{}') as voter_member_ids
from public.meal_week_options o
left join public.meal_votes v
  on v.meal_week_id = o.meal_week_id and v.recipe_id = o.recipe_id and v.meal_slot = o.meal_slot
group by o.id;

-- ===========================================================================
-- RPCs
-- ===========================================================================

-- Create a family, make the caller its first parent, and start a free plan.
-- One family per login (MVP).
create function public.create_family(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_family_id uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  if exists (select 1 from public.family_members where user_id = v_uid and archived_at is null) then
    raise exception 'already in a family' using errcode = '23505';
  end if;

  insert into public.families (name, owner_user_id)
  values (p_name, v_uid)
  returning id into v_family_id;

  insert into public.family_members (family_id, user_id, role, display_name)
  values (v_family_id, v_uid, 'parent', p_display_name);

  insert into public.subscriptions (family_id) values (v_family_id);

  return v_family_id;
end;
$$;

-- Create a single-use, 7-day parent invite. Returns the raw code once; only its
-- hash is stored.
create function public.create_family_invite(p_family_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_code text := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
begin
  select id into v_member_id from public.family_members
  where family_id = p_family_id and user_id = auth.uid() and role = 'parent' and archived_at is null;

  if v_member_id is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  insert into public.family_invites (family_id, kind, code_hash, role, created_by_member_id, expires_at)
  values (
    p_family_id, 'family_join', encode(extensions.digest(v_code, 'sha256'), 'hex'),
    'parent', v_member_id, now() + interval '7 days'
  );

  return v_code;
end;
$$;

-- What an invite link is for, before signing in. Reveals nothing without the code.
create function public.get_invite_preview(p_code text)
returns table (family_name text, invited_by text, role text, expires_at timestamptz, is_valid boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    f.name,
    m.display_name,
    i.role,
    i.expires_at,
    i.revoked_at is null
      and i.use_count < i.max_uses
      and (i.expires_at is null or i.expires_at > now())
      and i.kind = 'family_join'
      and i.role = 'parent'
  from public.family_invites i
  join public.families f on f.id = i.family_id
  left join public.family_members m on m.id = i.created_by_member_id
  where i.code_hash = encode(extensions.digest(p_code, 'sha256'), 'hex')
$$;

-- Join a family from an invite link. Parent invites only for now.
create function public.accept_family_invite(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.family_invites;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select * into v_invite from public.family_invites
  where code_hash = encode(extensions.digest(p_code, 'sha256'), 'hex')
  for update;

  if not found
     or v_invite.kind <> 'family_join'
     or v_invite.revoked_at is not null
     or v_invite.use_count >= v_invite.max_uses
     or (v_invite.expires_at is not null and v_invite.expires_at < now()) then
    raise exception 'invite is invalid or expired' using errcode = 'P0002';
  end if;

  if v_invite.role <> 'parent' then
    raise exception 'only parent invites can be accepted with a login' using errcode = '22023';
  end if;

  if exists (select 1 from public.family_members where user_id = v_uid and archived_at is null) then
    raise exception 'already in a family' using errcode = '23505';
  end if;

  -- Rejoining after leaving reactivates the old member row, keeping their history
  insert into public.family_members (family_id, user_id, role, display_name)
  values (v_invite.family_id, v_uid, 'parent', p_display_name)
  on conflict (user_id, family_id) where user_id is not null
  do update set archived_at = null, role = 'parent', display_name = excluded.display_name;

  update public.family_invites
  set use_count = use_count + 1, accepted_at = now()
  where id = v_invite.id;

  return v_invite.family_id;
end;
$$;

-- Leave a family. The member row is archived so votes and history stay intact.
-- A family always keeps at least one parent; the last parent deletes it instead.
create function public.leave_family(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not private.is_family_member(p_family_id) then
    raise exception 'not a member' using errcode = '42501';
  end if;

  -- Lock the family's parent rows so two parents can't both leave at once
  perform 1 from public.family_members
  where family_id = p_family_id and role = 'parent' and archived_at is null
  for update;

  if not exists (
    select 1 from public.family_members
    where family_id = p_family_id and role = 'parent' and archived_at is null and user_id <> v_uid
  ) then
    raise exception 'last parent cannot leave; delete the family instead' using errcode = '22023';
  end if;

  update public.family_members
  set archived_at = now()
  where family_id = p_family_id and user_id = v_uid;
end;
$$;

-- Child PINs (4-6 digits), set and cleared by parents
create function public.set_member_pin(p_member_id uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
begin
  select family_id into v_family_id from public.family_members
  where id = p_member_id and role = 'child' and archived_at is null;

  if v_family_id is null or not private.is_family_parent(v_family_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  if p_pin !~ '^[0-9]{4,6}$' then
    raise exception 'PIN must be 4 to 6 digits' using errcode = '22023';
  end if;

  update public.family_members
  set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf'))
  where id = p_member_id;
end;
$$;

create function public.clear_member_pin(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
begin
  select family_id into v_family_id from public.family_members
  where id = p_member_id and role = 'child';

  if v_family_id is null or not private.is_family_parent(v_family_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  update public.family_members set pin_hash = null where id = p_member_id;
end;
$$;

-- Check a child's PIN on a family device. A child without a PIN is open.
create function public.verify_member_pin(p_member_id uuid, p_pin text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_hash text;
begin
  select family_id, pin_hash into v_family_id, v_hash
  from public.family_members
  where id = p_member_id and role = 'child' and archived_at is null;

  if v_family_id is null or not private.is_family_member(v_family_id) then
    return false;
  end if;

  return v_hash is null or v_hash = extensions.crypt(p_pin, v_hash);
end;
$$;

-- Which children have a PIN, without exposing hashes
create function public.family_pin_status(p_family_id uuid)
returns table (member_id uuid, has_pin boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.pin_hash is not null
  from public.family_members m
  where m.family_id = p_family_id
    and m.role = 'child'
    and m.archived_at is null
    and private.is_family_member(p_family_id)
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_family(text, text),
  public.create_family_invite(uuid),
  public.accept_family_invite(text, text),
  public.leave_family(uuid),
  public.set_member_pin(uuid, text),
  public.clear_member_pin(uuid),
  public.verify_member_pin(uuid, text),
  public.family_pin_status(uuid)
to authenticated;
grant execute on function public.get_invite_preview(text) to anon, authenticated;

-- ===========================================================================
-- Realtime: live vote tallies and ballot changes
-- ===========================================================================

alter publication supabase_realtime add table public.meal_votes, public.meal_week_options, public.meal_weeks;

-- ===========================================================================
-- Storage: private recipe photos at recipe-photos/<family_id>/<file>
-- ===========================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "members read recipe photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'recipe-photos'
         and private.is_family_member(private.try_uuid((storage.foldername(name))[1])));
create policy "parents upload recipe photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'recipe-photos'
              and private.is_family_parent(private.try_uuid((storage.foldername(name))[1])));
create policy "parents update recipe photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'recipe-photos'
         and private.is_family_parent(private.try_uuid((storage.foldername(name))[1])));
create policy "parents delete recipe photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'recipe-photos'
         and private.is_family_parent(private.try_uuid((storage.foldername(name))[1])));
