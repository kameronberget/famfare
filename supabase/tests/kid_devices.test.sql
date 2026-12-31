-- Kid devices: a session carrying a kid's member_id acts as that kid only
-- while the device is registered, can't become a parent, and only parents
-- make sign-in codes. Run with: npm run db:test
begin;
select plan(15);

insert into auth.users (id, email, aud, role) values
  ('c0000000-0000-4000-8000-00000000000a', 'kd-parent@test.local', 'authenticated', 'authenticated'),
  ('c0000000-0000-4000-8000-0000000000d1', 'kid-d1@devices.famfare.invalid', 'authenticated', 'authenticated');

create temp table ids (key text primary key, id uuid, code text, token text);
grant all on ids to authenticated;

create function pg_temp.id(p_key text) returns uuid language sql as $$
  select id from ids where key = p_key
$$;

create function pg_temp.as_parent() returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'c0000000-0000-4000-8000-00000000000a', 'role', 'authenticated')::text, true);
end $$;

-- The kid device's token: its own user id, with the kid's member_id in app_metadata
create function pg_temp.as_kid_device() returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', 'c0000000-0000-4000-8000-0000000000d1', 'role', 'authenticated',
    'app_metadata', json_build_object('member_id', (select id from ids where key = 'kid')))::text, true);
end $$;

select pg_temp.as_parent();
insert into ids (key, id) select 'fam', public.create_family('Device Family', 'Parent');
insert into public.family_members (family_id, role, display_name) values (pg_temp.id('fam'), 'child', 'Kid');
insert into ids (key, id) select 'kid', id from public.family_members where family_id = pg_temp.id('fam') and role = 'child';
select ok(pg_temp.id('kid') is not null, 'parents can still add kids');

insert into ids (key, code, token) select 'code', c.code, c.token from public.create_kid_device_code(pg_temp.id('kid')) c;
select ok((select code from ids where key = 'code') ~ '^[A-HJKMNP-Z2-9]{8}$', 'a parent makes an 8-character code without look-alikes');
select ok((select token from ids where key = 'code') ~ '^[A-Za-z0-9_-]{32}$', 'and a long URL-safe token for the QR code');
reset role;
select is(
  (select token_hash from public.kid_device_codes where member_id = pg_temp.id('kid') and used_at is null),
  encode(extensions.digest((select token from ids where key = 'code'), 'sha256'), 'hex'),
  'only hashes are stored');
select pg_temp.as_parent();

-- Before the device is registered, the token grants nothing
select pg_temp.as_kid_device();
select is((select count(*)::int from public.families), 0, 'an unregistered device sees nothing');

-- The server registers the device after redeeming the code
reset role;
insert into public.kid_devices (family_id, member_id, user_id)
values (pg_temp.id('fam'), pg_temp.id('kid'), 'c0000000-0000-4000-8000-0000000000d1');

select pg_temp.as_kid_device();
select is((select count(*)::int from public.families), 1, 'a registered kid device sees its family');
select ok(not private.is_family_parent(pg_temp.id('fam')), 'but has no parent rights');
select throws_ok($$ select public.create_family('Kid Family', 'Kid') $$, '42501', null, 'and can''t start a family');
select throws_ok($$ select public.create_kid_device_code(pg_temp.id('kid')) $$, '42501', null, 'or make sign-in codes');

select pg_temp.as_parent();
select is((select count(*)::int from public.kid_devices), 1, 'parents see their kids'' devices');

-- Signing the device out (deleting its account) ends access at once
reset role;
delete from auth.users where id = 'c0000000-0000-4000-8000-0000000000d1';
select pg_temp.as_kid_device();
select is((select count(*)::int from public.families), 0, 'a signed-out device loses access immediately');

-- Rate limit: 10 attempts per network per 10 minutes; the server alone checks it
reset role;
set local role service_role;
select is(
  (select count(*)::int from generate_series(1, 10) where public.allow_kid_login_attempt('net-1')),
  10, 'ten attempts from one network go ahead');
select ok(not public.allow_kid_login_attempt('net-1'), 'the eleventh is refused');
select ok(public.allow_kid_login_attempt('net-2'), 'other networks are unaffected');
reset role;
select pg_temp.as_parent();
select throws_ok($$ select public.allow_kid_login_attempt('net-3') $$, '42501', null, 'signed-in users can''t touch the limiter');

select * from finish();
rollback;
