-- Meal ratings: after eating, each family member (kids too) gives a meal from
-- the past week 1–5 stars. Ratings and vote history feed the family's meal
-- scores, which the AI meal planner will use. Addition to docs/DATABASE.md.

create table public.meal_ratings (
  id                 uuid primary key default gen_random_uuid(),
  family_id          uuid not null references public.families (id) on delete cascade,
  -- The meal as served on a day, so the same recipe can be rated each time
  meal_plan_entry_id uuid not null references public.meal_plan_entries (id) on delete cascade,
  recipe_id          uuid not null,
  member_id          uuid not null,
  stars              smallint not null check (stars between 1 and 5),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (meal_plan_entry_id, member_id),
  foreign key (recipe_id, family_id) references public.recipes (id, family_id),
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create index meal_ratings_family_recipe_idx on public.meal_ratings (family_id, recipe_id);

create trigger meal_ratings_updated_at before update on public.meal_ratings
  for each row execute function private.set_updated_at();

-- The entry is this recipe, in this family, served in the last 7 days (today
-- included) by the family's own calendar
create function private.can_rate_entry(p_entry_id uuid, p_recipe_id uuid, p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.meal_plan_entries e
    join public.families f on f.id = e.family_id
    where e.id = p_entry_id
      and e.family_id = p_family_id
      and e.recipe_id = p_recipe_id
      and e.plan_date between (now() at time zone f.timezone)::date - 7 and (now() at time zone f.timezone)::date
  )
$$;
grant execute on function private.can_rate_entry(uuid, uuid, uuid) to authenticated;

alter table public.meal_ratings enable row level security;

-- Everyone in the family sees ratings (they're the family's scores). Members
-- rate as themselves, or a parent for a child, while the meal is ratable.
create policy meal_ratings_read on public.meal_ratings for select to authenticated
  using (private.is_family_member(family_id));
create policy meal_ratings_insert on public.meal_ratings for insert to authenticated
  with check (
    private.can_vote_as(member_id, family_id)
    and private.can_rate_entry(meal_plan_entry_id, recipe_id, family_id)
  );
create policy meal_ratings_update on public.meal_ratings for update to authenticated
  using (private.can_vote_as(member_id, family_id) and private.can_rate_entry(meal_plan_entry_id, recipe_id, family_id))
  with check (private.can_vote_as(member_id, family_id) and private.can_rate_entry(meal_plan_entry_id, recipe_id, family_id));
create policy meal_ratings_delete on public.meal_ratings for delete to authenticated
  using (private.can_vote_as(member_id, family_id) and private.can_rate_entry(meal_plan_entry_id, recipe_id, family_id));

revoke update on public.meal_ratings from anon, authenticated;
grant update (stars) on public.meal_ratings to authenticated;
