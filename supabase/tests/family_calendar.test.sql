-- Family calendar access: parents-only events stay with parents, email
-- suggestions stay with the parent whose mailbox they came from, synced
-- calendars are changed only by their owner, and the scan log is server-only.
-- Run with: npm run db:test
begin;
select plan(13);

insert into auth.users (id, email, aud, role) values
  ('70000000-0000-4000-8000-00000000000a', 'cal-a@test.local', 'authenticated', 'authenticated'),
  ('70000000-0000-4000-8000-00000000000b', 'cal-b@test.local', 'authenticated', 'authenticated'),
  ('70000000-0000-4000-8000-00000000000c', 'cal-c@test.local', 'authenticated', 'authenticated');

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
      when 'a' then '70000000-0000-4000-8000-00000000000a'
      when 'b' then '70000000-0000-4000-8000-00000000000b'
      when 'c' then '70000000-0000-4000-8000-00000000000c' end,
    'role', 'authenticated')::text, true);
end $$;

-- Parent A with co-parent C; parent B in another family
select pg_temp.as_user('a');
insert into ids (key, id) select 'fam', public.create_family('Cal Family', 'A');
insert into ids (key, id) select 'member_a', id from public.family_members where user_id = auth.uid();
insert into ids (key, code) select 'invite', public.create_family_invite(pg_temp.id('fam'));
select pg_temp.as_user('c');
select public.accept_family_invite((select code from ids where key = 'invite'), 'C');
select pg_temp.as_user('b');
insert into ids (key, id) select 'fam_b', public.create_family('Other', 'B');

-- Parents add events by hand
select pg_temp.as_user('a');
select lives_ok(
  $$ insert into public.calendar_events (family_id, title, starts_at, visibility)
     values (pg_temp.id('fam'), 'Picture day', now() + interval '2 days', 'family'),
            (pg_temp.id('fam'), 'Surprise party planning', now() + interval '3 days', 'parents_only') $$,
  'a parent adds family and parents-only events');
select throws_ok(
  $$ insert into public.calendar_events (family_id, title, starts_at) values (pg_temp.id('fam_b'), 'Nope', now()) $$,
  '42501', null, 'cannot add events to another family');
select throws_ok(
  $$ insert into public.calendar_events (family_id, source, title, starts_at) values (pg_temp.id('fam'), 'calendar', 'Fake sync', now()) $$,
  null, null, 'parents cannot write synced events');

select pg_temp.as_user('c');
select is((select count(*)::int from public.calendar_events), 2, 'a co-parent sees both events');
select pg_temp.as_user('b');
select is((select count(*)::int from public.calendar_events), 0, 'another family sees none');

-- The server stores a connected account, its calendar, a synced event, a suggestion and a scan log row
reset role;
set local role service_role;
with acct as (
  insert into public.connected_accounts (family_id, member_id, user_id, provider, account_type, external_account_id, email)
  values (pg_temp.id('fam'), pg_temp.id('member_a'), '70000000-0000-4000-8000-00000000000a', 'google', 'google', 'g-cal', 'a@gmail.com')
  returning id
)
insert into ids (key, id) select 'acct', id from acct;
with src as (
  insert into public.calendar_sources (family_id, owner_member_id, user_id, connected_account_id, external_calendar_id, name, share_mode)
  values (pg_temp.id('fam'), pg_temp.id('member_a'), '70000000-0000-4000-8000-00000000000a', pg_temp.id('acct'), 'primary', 'Work', 'busy')
  returning id
)
insert into ids (key, id) select 'src', id from src;
insert into public.calendar_events (family_id, source, calendar_source_id, external_uid, title, starts_at)
values (pg_temp.id('fam'), 'calendar', pg_temp.id('src'), 'evt-1', 'A busy', now() + interval '1 day');
insert into public.event_suggestions (family_id, user_id, connected_account_id, title, starts_at)
values (pg_temp.id('fam'), '70000000-0000-4000-8000-00000000000a', pg_temp.id('acct'), 'Field trip', now() + interval '5 days');
insert into public.email_scan_log (family_id, connected_account_id, external_message_id, outcome)
values (pg_temp.id('fam'), pg_temp.id('acct'), 'msg-1', 'none');

select pg_temp.as_user('c');
select is((select count(*)::int from public.event_suggestions), 0, 'a co-parent cannot see another parent''s email suggestions');
select is((select count(*)::int from public.calendar_sources), 0, 'a co-parent cannot see another parent''s calendar list');
select is((select count(*)::int from public.calendar_events where source = 'calendar'), 1, 'but sees the shared busy block');
select throws_ok($$ select count(*) from public.email_scan_log $$, '42501', null, 'the scan log is server-only');

select pg_temp.as_user('a');
select is((select count(*)::int from public.event_suggestions), 1, 'a parent sees their own suggestions');
select lives_ok(
  $$ update public.calendar_sources set share_mode = 'details' where id = pg_temp.id('src') $$,
  'a parent changes how their calendar is shared');
select throws_ok(
  $$ update public.calendar_sources set name = 'Renamed' where id = pg_temp.id('src') $$,
  '42501', null, 'but cannot change anything else about it');
delete from public.calendar_events where source = 'calendar';
select is((select count(*)::int from public.calendar_events where source = 'calendar'), 1,
  'synced events cannot be deleted by hand');

select * from finish();
rollback;
