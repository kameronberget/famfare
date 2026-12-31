-- Harder-to-misuse kid sign-in:
--   * each code also gets a long random token for the QR code (192 bits,
--     unguessable), so only the short typed code is guessable at all
--   * attempts are rate limited per network: 10 per 10 minutes
-- Addition to docs/DATABASE.md.

alter table public.kid_device_codes add column token_hash text unique;

-- Now returns the short code (to type) and the long token (for the QR code)
drop function public.create_kid_device_code(uuid);

create function public.create_kid_device_code(p_member_id uuid)
returns table (code text, token text)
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
  v_token text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
begin
  select m.family_id into v_family_id from public.family_members m
  where m.id = p_member_id and m.role = 'child' and m.archived_at is null;
  select m.id into v_parent_id from public.family_members m
  where m.family_id = v_family_id and m.user_id = auth.uid() and m.role = 'parent' and m.archived_at is null;
  if v_family_id is null or v_parent_id is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  for i in 0..7 loop
    v_code := v_code || substr(v_alphabet, 1 + get_byte(v_bytes, i) % length(v_alphabet), 1);
  end loop;

  -- Any earlier unused code for this kid stops working
  update public.kid_device_codes set used_at = now() where member_id = p_member_id and used_at is null;
  insert into public.kid_device_codes (family_id, member_id, code_hash, token_hash, created_by_member_id)
  values (
    v_family_id, p_member_id,
    encode(extensions.digest(v_code, 'sha256'), 'hex'),
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    v_parent_id
  );
  return query select v_code, v_token;
end;
$$;

revoke execute on function public.create_kid_device_code(uuid) from public, anon;
grant execute on function public.create_kid_device_code(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Rate limit: every sign-in attempt from a network (keyed by a keyed hash of
-- its IP, never the IP itself) counts; the 11th within 10 minutes is refused.
-- ---------------------------------------------------------------------------
create table public.kid_login_attempts (
  id         bigint generated always as identity primary key,
  client_key text not null,
  created_at timestamptz not null default now()
);
create index kid_login_attempts_key_time_idx on public.kid_login_attempts (client_key, created_at);

alter table public.kid_login_attempts enable row level security;
revoke all on public.kid_login_attempts from anon, authenticated;

-- Records an attempt and says whether it may go ahead. A per-client lock makes
-- a burst of simultaneous requests count one at a time.
create function public.allow_kid_login_attempt(p_client_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent int;
begin
  perform pg_advisory_xact_lock(hashtextextended('kid_login:' || p_client_key, 0));
  select count(*) into v_recent from public.kid_login_attempts
  where client_key = p_client_key and created_at > now() - interval '10 minutes';
  if v_recent >= 10 then
    return false;
  end if;
  insert into public.kid_login_attempts (client_key) values (p_client_key);
  -- Keep the table small
  delete from public.kid_login_attempts where created_at < now() - interval '1 day';
  return true;
end;
$$;

revoke execute on function public.allow_kid_login_attempt(text) from public, anon, authenticated;
grant execute on function public.allow_kid_login_attempt(text) to service_role;
