-- Push subscriptions are private to the device's signed-in user. Run with: npm run db:test
begin;
select plan(6);

insert into auth.users (id, email, aud, role) values
  ('50000000-0000-4000-8000-00000000000a', 'push-a@test.local', 'authenticated', 'authenticated'),
  ('50000000-0000-4000-8000-00000000000b', 'push-b@test.local', 'authenticated', 'authenticated'),
  ('50000000-0000-4000-8000-00000000000c', 'push-c@test.local', 'authenticated', 'authenticated');

create temp table ids (key text primary key, id uuid, code text);
grant all on ids to authenticated;

create function pg_temp.id(p_key text) returns uuid language sql as $$
  select id from ids where key = p_key
$$;

create function pg_temp.as_user(p_key text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', case p_key
      when 'a' then '50000000-0000-4000-8000-00000000000a'
      when 'b' then '50000000-0000-4000-8000-00000000000b'
      when 'c' then '50000000-0000-4000-8000-00000000000c' end,
    'role', 'authenticated')::text, true);
end $$;

-- Parent A, with co-parent C in the same family; parent B elsewhere
select pg_temp.as_user('a');
insert into ids (key, id) select 'fam', public.create_family('Push Family', 'A');
insert into ids (key, id) select 'member_a', id from public.family_members where user_id = auth.uid();
insert into ids (key, code) select 'invite', public.create_family_invite(pg_temp.id('fam'));
select pg_temp.as_user('c');
select public.accept_family_invite((select code from ids where key = 'invite'), 'C');

select pg_temp.as_user('a');
select lives_ok(
  $$ insert into public.push_subscriptions (family_id, member_id, endpoint, p256dh, auth)
     values (pg_temp.id('fam'), pg_temp.id('member_a'), 'https://push.example/a', 'k', 's') $$,
  'a parent subscribes their device');
select is((select count(*)::int from public.push_subscriptions), 1, 'they see their own subscription');

select pg_temp.as_user('c');
select is((select count(*)::int from public.push_subscriptions), 0, 'a co-parent cannot read another device''s subscription');
select throws_ok(
  $$ insert into public.push_subscriptions (family_id, member_id, endpoint, p256dh, auth)
     values (pg_temp.id('fam'), pg_temp.id('member_a'), 'https://push.example/c', 'k', 's') $$,
  '42501', null, 'cannot subscribe as another member');

select pg_temp.as_user('b');
select public.create_family('Other', 'B');
insert into ids (key, id) select 'member_b', id from public.family_members where user_id = auth.uid();
select throws_ok(
  $$ insert into public.push_subscriptions (family_id, member_id, endpoint, p256dh, auth)
     values (pg_temp.id('fam'), pg_temp.id('member_b'), 'https://push.example/b', 'k', 's') $$,
  null, null, 'cannot subscribe to another family');
delete from public.push_subscriptions;
select pg_temp.as_user('a');
select is((select count(*)::int from public.push_subscriptions), 1, 'other users cannot delete it');

select * from finish();
rollback;
