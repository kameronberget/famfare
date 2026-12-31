-- Calendar feed links: only parents make or turn them off, a family has one
-- live link, only the token's hash is stored, and event copies are server-only.
-- Run with: npm run db:test
begin;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('80000000-0000-4000-8000-00000000000a', 'feed-a@test.local', 'authenticated', 'authenticated'),
  ('80000000-0000-4000-8000-00000000000b', 'feed-b@test.local', 'authenticated', 'authenticated');

create temp table ids (key text primary key, id uuid, code text);
grant all on ids to authenticated, service_role;

create function pg_temp.id(p_key text) returns uuid language sql as $$
  select id from ids where key = p_key
$$;

create function pg_temp.as_user(p_key text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', case p_key
      when 'a' then '80000000-0000-4000-8000-00000000000a'
      when 'b' then '80000000-0000-4000-8000-00000000000b' end,
    'role', 'authenticated')::text, true);
end $$;

select pg_temp.as_user('a');
insert into ids (key, id) select 'fam', public.create_family('Feed Family', 'A');
insert into ids (key, code) select 'token1', public.create_calendar_feed(pg_temp.id('fam'));
select ok(length((select code from ids where key = 'token1')) >= 30, 'a parent gets a long random token');
select is(
  (select token_hash from public.calendar_feeds where revoked_at is null),
  encode(extensions.digest((select code from ids where key = 'token1'), 'sha256'), 'hex'),
  'only the token''s hash is stored');

insert into ids (key, code) select 'token2', public.create_calendar_feed(pg_temp.id('fam'));
select is((select count(*)::int from public.calendar_feeds where revoked_at is null), 1, 'a new link replaces the old one');
select is((select count(*)::int from public.calendar_feeds), 2, 'the old link is kept, turned off');

select throws_ok(
  $$ insert into public.calendar_feeds (family_id, token_hash) values (pg_temp.id('fam'), 'x') $$,
  '42501', null, 'feeds are made only through the function');

select pg_temp.as_user('b');
select public.create_family('Other', 'B');
select throws_ok($$ select public.create_calendar_feed(pg_temp.id('fam')) $$, '42501', null, 'cannot make a link for another family');
select throws_ok($$ select public.revoke_calendar_feed(pg_temp.id('fam')) $$, '42501', null, 'cannot turn off another family''s link');
select throws_ok($$ select count(*) from public.calendar_event_copies $$, '42501', null, 'event copies are server-only');

select pg_temp.as_user('a');
select public.revoke_calendar_feed(pg_temp.id('fam'));
select is((select count(*)::int from public.calendar_feeds where revoked_at is null), 0, 'a parent turns the link off');

select * from finish();
rollback;
