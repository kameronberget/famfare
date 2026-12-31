-- Step 5: Web Push subscriptions (addition to docs/DATABASE.md).
--
-- One row per device that turned on notifications. Devices sign in as a parent
-- (children use the shared family device), so rows belong to the signed-in user.
-- Endpoints and keys are device secrets: each user sees only their own rows, and
-- sending happens server-side with the service role, always filtered by family_id.

create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  member_id    uuid not null,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create index push_subscriptions_family_idx on public.push_subscriptions (family_id);

alter table public.push_subscriptions enable row level security;

create policy push_own_read on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_own_insert on public.push_subscriptions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and member_id in (select private.current_member_ids())
    and private.is_family_member(family_id)
  );
create policy push_own_update on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and member_id in (select private.current_member_ids()));
create policy push_own_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
