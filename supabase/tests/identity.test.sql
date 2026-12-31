-- Identity, members, PINs and invites. Run with: npm run db:test
begin;
select plan(30);

insert into auth.users (id, email, aud, role) values
  ('10000000-0000-4000-8000-00000000000a', 'parent-a@test.local', 'authenticated', 'authenticated'),
  ('10000000-0000-4000-8000-00000000000b', 'parent-b@test.local', 'authenticated', 'authenticated'),
  ('10000000-0000-4000-8000-00000000000c', 'coparent@test.local', 'authenticated', 'authenticated');

create temp table ids (key text primary key, id uuid, code text);
grant all on ids to authenticated, anon;

create function pg_temp.as_user(p_key text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', case p_key
      when 'a' then '10000000-0000-4000-8000-00000000000a'
      when 'b' then '10000000-0000-4000-8000-00000000000b'
      when 'c' then '10000000-0000-4000-8000-00000000000c' end,
    'role', 'authenticated')::text, true);
end $$;

create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;

create function pg_temp.id(p_key text) returns uuid language sql as $$
  select id from ids where key = p_key
$$;

-- Parent A sets up a family ----------------------------------------------------
select pg_temp.as_user('a');
insert into ids (key, id) select 'fam_a', public.create_family('Family A', 'Parent A');

select is((select plan from public.subscriptions), 'free', 'a new family starts on the free plan');
select throws_ok($$ select public.create_family('Second', 'Parent A') $$,
  '23505', null, 'one family per login');

with r as (
  insert into public.family_members (family_id, role, display_name, avatar_url)
  values (pg_temp.id('fam_a'), 'child', 'Kiddo', 'emoji:fox') returning id)
insert into ids (key, id) select 'kid', id from r;

select is((select count(*)::int from public.family_members where archived_at is null), 2,
  'parent sees parent + child');
select throws_ok(
  $$ insert into public.family_members (family_id, role, display_name)
     values (pg_temp.id('fam_a'), 'parent', 'Sneaky') $$,
  '42501', null, 'parents cannot add other parents directly');
select throws_ok($$ select pin_hash from public.family_members $$,
  '42501', null, 'PIN hashes are not readable');

-- PINs
select is((select has_pin from public.family_pin_status(pg_temp.id('fam_a'))), false, 'new child has no PIN');
select ok(public.verify_member_pin(pg_temp.id('kid'), ''), 'a child without a PIN is open');
select public.set_member_pin(pg_temp.id('kid'), '4321');
select is((select has_pin from public.family_pin_status(pg_temp.id('fam_a'))), true, 'PIN status reflects set PIN');
select ok(public.verify_member_pin(pg_temp.id('kid'), '4321'), 'correct PIN verifies');
select ok(not public.verify_member_pin(pg_temp.id('kid'), '0000'), 'wrong PIN fails');
select throws_ok($$ select public.set_member_pin(pg_temp.id('kid'), '12') $$,
  '22023', null, 'PINs are 4-6 digits');

-- Column and row guards on members
select throws_ok($$ update public.family_members set role = 'parent' where id = pg_temp.id('kid') $$,
  '42501', null, 'roles cannot be changed with an update');
select throws_ok(
  $$ update public.family_members set archived_at = now() where user_id = auth.uid() $$,
  '42501', null, 'a parent cannot archive themselves with an update');
select lives_ok($$ update public.family_members set display_name = 'Kid' where id = pg_temp.id('kid') $$,
  'parents can rename children');

-- Invites: raw code returned once, only the hash stored
insert into ids (key, code) select 'invite', public.create_family_invite(pg_temp.id('fam_a'));
select isnt((select code_hash from public.family_invites), (select code from ids where key = 'invite'),
  'only the invite code hash is stored');
select throws_ok(
  $$ insert into public.family_invites (family_id, code_hash) values (pg_temp.id('fam_a'), 'x') $$,
  '42501', null, 'invites are created only through create_family_invite');

select pg_temp.as_anon();
select is((select family_name from public.get_invite_preview((select code from ids where key = 'invite'))),
  'Family A', 'anyone with the code can preview the invite');
select is((select count(*)::int from public.get_invite_preview('not-a-real-code')), 0,
  'unknown codes reveal nothing');
select is((select count(*)::int from public.families), 0, 'anon sees no families');

-- Parent B is isolated from family A -------------------------------------------
select pg_temp.as_user('b');
insert into ids (key, id) select 'fam_b', public.create_family('Family B', 'Parent B');

select is((select count(*)::int from public.families), 1, 'parent B sees only their family');
select is((select count(*)::int from public.family_invites), 0, 'parent B cannot see family A invites');
select ok(not public.verify_member_pin(pg_temp.id('kid'), '4321'), 'parent B cannot check family A PINs');
select throws_ok($$ select public.set_member_pin(pg_temp.id('kid'), '9999') $$,
  '42501', null, 'parent B cannot set family A PINs');
select throws_ok($$ insert into public.recipes (family_id, title) values (pg_temp.id('fam_a'), 'Intruder') $$,
  '42501', null, 'parent B cannot add recipes to family A');
select throws_ok(
  $$ select public.accept_family_invite((select code from ids where key = 'invite'), 'B') $$,
  '23505', null, 'cannot accept an invite while in another family');

-- Co-parent joins, then leaves -------------------------------------------------------
select pg_temp.as_user('c');
select is(public.accept_family_invite((select code from ids where key = 'invite'), 'Co-parent'),
  pg_temp.id('fam_a'), 'co-parent accepts the invite');
select throws_ok(
  $$ select public.accept_family_invite((select code from ids where key = 'invite'), 'Again') $$,
  'P0002', null, 'invites are single-use');

select pg_temp.as_user('a');
select lives_ok($$ select public.leave_family(pg_temp.id('fam_a')) $$,
  'a parent can leave when another parent remains');
select is((select count(*)::int from public.families), 0, 'after leaving, the family is not visible');

select pg_temp.as_user('c');
select throws_ok($$ select public.leave_family(pg_temp.id('fam_a')) $$,
  '22023', null, 'the last parent cannot leave');

select * from finish();
rollback;
