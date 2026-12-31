-- Kids sign in on their own devices with a one-time code from a parent (shown
-- as a QR code). Each device gets its own auth user whose app_metadata carries
-- the kid's member_id; private.current_member_ids() already treats such a
-- session as that kid, so every existing policy applies with kid rights and
-- no parent rights. Addition to docs/DATABASE.md.

-- ---------------------------------------------------------------------------
-- kid_devices: one per signed-in kid device. Deleting the auth user (signing
-- the device out) removes the row, which ends the kid's access at once.
-- ---------------------------------------------------------------------------
create table public.kid_devices (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  member_id    uuid not null,
  user_id      uuid not null unique references auth.users (id) on delete cascade,
  label        text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz,
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create index kid_devices_family_idx on public.kid_devices (family_id);

alter table public.kid_devices enable row level security;
-- Parents see their kids' devices; signing in and out happens on the server
create policy kid_devices_parent_read on public.kid_devices for select to authenticated
  using (private.is_family_parent(family_id));
revoke insert, update, delete on public.kid_devices from anon, authenticated;

-- ---------------------------------------------------------------------------
-- kid_device_codes: one-time sign-in codes, valid 10 minutes. Only the hash
-- is stored; the server redeems them.
-- ---------------------------------------------------------------------------
create table public.kid_device_codes (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references public.families (id) on delete cascade,
  member_id            uuid not null,
  code_hash            text not null unique,
  created_by_member_id uuid,
  expires_at           timestamptz not null default now() + interval '10 minutes',
  used_at              timestamptz,
  created_at           timestamptz not null default now(),
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);

alter table public.kid_device_codes enable row level security;
revoke all on public.kid_device_codes from anon, authenticated;

-- A parent makes a code for one of their kids. Returns it once, as 8
-- characters from an alphabet without look-alikes (no 0/O, 1/I/L).
create function public.create_kid_device_code(p_member_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_parent_id uuid;
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code text := '';
begin
  select family_id into v_family_id from public.family_members
  where id = p_member_id and role = 'child' and archived_at is null;
  select id into v_parent_id from public.family_members
  where family_id = v_family_id and user_id = auth.uid() and role = 'parent' and archived_at is null;
  if v_family_id is null or v_parent_id is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  for i in 0..7 loop
    v_code := v_code || substr(v_alphabet, 1 + get_byte(v_bytes, i) % length(v_alphabet), 1);
  end loop;

  -- Any earlier unused code for this kid stops working
  update public.kid_device_codes set used_at = now() where member_id = p_member_id and used_at is null;
  insert into public.kid_device_codes (family_id, member_id, code_hash, created_by_member_id)
  values (v_family_id, p_member_id, encode(extensions.digest(v_code, 'sha256'), 'hex'), v_parent_id);
  return v_code;
end;
$$;

revoke execute on function public.create_kid_device_code(uuid) from public, anon;
grant execute on function public.create_kid_device_code(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- A kid session counts only while its device is registered (and the kid is
-- active), so signing a device out takes effect immediately, even though its
-- access token lives on for up to an hour.
-- ---------------------------------------------------------------------------
create or replace function private.current_member_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.family_members m
  where m.archived_at is null
    and (m.user_id = (select auth.uid())
         or (m.id = nullif((select auth.jwt()) -> 'app_metadata' ->> 'member_id', '')::uuid
             and exists (select 1 from public.kid_devices d
                         where d.user_id = (select auth.uid()) and d.member_id = m.id)))
$$;

-- A kid device can't become a parent: no families or parent rows for it.
-- One function per table: PL/pgSQL can't reference a column the row lacks,
-- even in a branch that never runs.
create function private.is_kid_device_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null and exists (select 1 from public.kid_devices where user_id = p_user_id)
$$;

create function private.reject_kid_device_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_kid_device_user(new.owner_user_id) then
    raise exception 'kid devices can''t do that' using errcode = '42501';
  end if;
  return new;
end $$;

create function private.reject_kid_device_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_kid_device_user(new.user_id) then
    raise exception 'kid devices can''t do that' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger families_no_kid_owner before insert or update of owner_user_id on public.families
  for each row execute function private.reject_kid_device_owner();
create trigger family_members_no_kid_user before insert or update of user_id on public.family_members
  for each row execute function private.reject_kid_device_member();

revoke execute on function private.reject_kid_device_owner(), private.reject_kid_device_member() from public, anon, authenticated;
