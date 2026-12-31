-- Chores. Parents create chores worth points:
--   assigned  given to particular kids, each on their own days of the week
--             (feed the animals: Emma Mon/Wed/Fri, Jack Sun/Tue/Thu/Sat)
--   pool      open on the chore's days; the first kid to do it that day earns it
-- Kids earn the points when they mark a chore done (a trigger awards them, as
-- for other kid points); parents can mark it done or undo it for them.
-- Addition to docs/DATABASE.md.

create table public.chores (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  title                text not null check (length(trim(title)) between 1 and 80),
  notes                text check (length(notes) <= 300),
  points               int not null check (points between 1 and 100),
  kind                 text not null check (kind in ('assigned', 'pool')),
  -- Pool chores: days it's open (0 = Sunday ... 6 = Saturday)
  pool_days            smallint[] not null default '{0,1,2,3,4,5,6}'
                       check (pool_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  created_by_member_id uuid,
  archived_at          timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (id, family_id)
);
create index chores_family_active_idx on public.chores (family_id) where archived_at is null;

create table public.chore_assignments (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families (id) on delete cascade,
  chore_id   uuid not null,
  member_id  uuid not null,
  days       smallint[] not null
             check (cardinality(days) > 0 and days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  created_at timestamptz not null default now(),
  unique (chore_id, member_id),
  foreign key (chore_id, family_id) references public.chores (id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);

create table public.chore_completions (
  id                  uuid primary key default gen_random_uuid(),
  family_id           uuid not null references public.families (id) on delete cascade,
  chore_id            uuid not null,
  member_id           uuid not null,
  -- The family-local day the chore was due
  due_date            date not null,
  -- Set from the chore when saved; pool chores pay one kid per day
  from_pool           boolean not null default false,
  -- Who tapped it: the kid, or a parent overriding
  marked_by_member_id uuid,
  created_at          timestamptz not null default now(),
  unique (chore_id, member_id, due_date),
  foreign key (chore_id, family_id) references public.chores (id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create unique index chore_completions_pool_once_uq on public.chore_completions (chore_id, due_date) where from_pool;
create index chore_completions_family_date_idx on public.chore_completions (family_id, due_date);

create trigger chores_updated_at before update on public.chores
  for each row execute function private.set_updated_at();

create function private.set_completion_pool()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.from_pool := coalesce((select kind = 'pool' from public.chores where id = new.chore_id), false);
  return new;
end $$;

create trigger chore_completions_pool before insert on public.chore_completions
  for each row execute function private.set_completion_pool();

-- The chore was due for this kid on this day, and the day is within the last
-- week (today included) by the family's calendar
create function private.can_complete_chore(p_chore_id uuid, p_member_id uuid, p_due date, p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.chores c
    join public.families f on f.id = c.family_id
    join public.family_members m on m.id = p_member_id and m.family_id = c.family_id
    where c.id = p_chore_id and c.family_id = p_family_id and c.archived_at is null
      and m.role = 'child' and m.archived_at is null
      and p_due between (now() at time zone f.timezone)::date - 7 and (now() at time zone f.timezone)::date
      and (
        (c.kind = 'pool' and extract(dow from p_due)::smallint = any (c.pool_days))
        or (c.kind = 'assigned' and exists (
          select 1 from public.chore_assignments a
          where a.chore_id = c.id and a.member_id = p_member_id
            and extract(dow from p_due)::smallint = any (a.days)
        ))
      )
  )
$$;
grant execute on function private.can_complete_chore(uuid, uuid, date, uuid) to authenticated;

alter table public.chores enable row level security;
alter table public.chore_assignments enable row level security;
alter table public.chore_completions enable row level security;

-- Everyone in the family sees chores; parents manage them
create policy chores_read on public.chores for select to authenticated
  using (private.is_family_member(family_id));
create policy chores_parent_write on public.chores for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

create policy chore_assignments_read on public.chore_assignments for select to authenticated
  using (private.is_family_member(family_id));
create policy chore_assignments_parent_write on public.chore_assignments for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

-- A kid (on a parent's device) or a parent marks a due chore done, or undoes it
create policy chore_completions_read on public.chore_completions for select to authenticated
  using (private.is_family_member(family_id));
create policy chore_completions_insert on public.chore_completions for insert to authenticated
  with check (
    private.can_vote_as(member_id, family_id)
    and private.can_complete_chore(chore_id, member_id, due_date, family_id)
  );
create policy chore_completions_delete on public.chore_completions for delete to authenticated
  using (
    private.can_vote_as(member_id, family_id)
    and due_date >= (select (now() at time zone f.timezone)::date - 7 from public.families f where f.id = family_id)
  );
revoke update on public.chore_completions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Points for chores, through the kid_points ledger
-- ---------------------------------------------------------------------------
alter table public.kid_points drop constraint kid_points_kind_check;
alter table public.kid_points add constraint kid_points_kind_check
  check (kind in ('vote', 'rating', 'restock', 'cooking', 'chore'));

create function private.points_for_chore()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chore public.chores;
begin
  if tg_op = 'INSERT' then
    select * into v_chore from public.chores where id = new.chore_id;
    perform private.award_points(new.family_id, new.member_id, 'chore', v_chore.points, new.id::text, v_chore.title);
    return new;
  end if;
  perform private.revoke_points(old.member_id, 'chore', old.id::text);
  return old;
end $$;

create trigger chore_completions_points after insert or delete on public.chore_completions
  for each row execute function private.points_for_chore();

revoke execute on function private.points_for_chore(), private.set_completion_pool() from public, anon, authenticated;
