-- Ballots, votes and plans, including a child device session. Run with: npm run db:test
begin;
select plan(22);

insert into auth.users (id, email, aud, role) values
  ('30000000-0000-4000-8000-00000000000a', 'vote-a@test.local', 'authenticated', 'authenticated'),
  ('30000000-0000-4000-8000-00000000000b', 'vote-b@test.local', 'authenticated', 'authenticated');

create temp table ids (key text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.id(p_key text) returns uuid language sql as $$
  select id from ids where key = p_key
$$;

create function pg_temp.as_user(p_key text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', case p_key
      when 'a' then '30000000-0000-4000-8000-00000000000a'
      when 'b' then '30000000-0000-4000-8000-00000000000b' end,
    'role', 'authenticated')::text, true);
end $$;

-- A kid's own device session: its own auth user, registered in kid_devices
-- (as kid sign-in does), with the kid's member_id in app_metadata
create function pg_temp.as_child(p_key text) returns void language plpgsql as $$
declare
  v_member uuid := pg_temp.id(p_key);
  v_user uuid := md5('kid-device:' || v_member::text)::uuid;
begin
  perform set_config('role', 'postgres', true);
  insert into auth.users (id, email, aud, role)
  values (v_user, v_user::text || '@devices.famfare.invalid', 'authenticated', 'authenticated')
  on conflict (id) do nothing;
  insert into public.kid_devices (family_id, member_id, user_id)
  select family_id, id, v_user from public.family_members where id = v_member
  on conflict (user_id) do nothing;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', v_user, 'role', 'authenticated',
    'app_metadata', json_build_object('member_id', v_member))::text, true);
end $$;

-- Family A: parent, two kids, three recipes, a draft ballot ----------------------
select pg_temp.as_user('a');
insert into ids select 'fam', public.create_family('Vote Family', 'Parent');
insert into ids select 'parent', id from public.family_members where role = 'parent';

with r as (insert into public.family_members (family_id, role, display_name)
           values (pg_temp.id('fam'), 'child', 'Kid One') returning id)
insert into ids select 'kid1', id from r;
with r as (insert into public.family_members (family_id, role, display_name)
           values (pg_temp.id('fam'), 'child', 'Kid Two') returning id)
insert into ids select 'kid2', id from r;

with r as (insert into public.recipes (family_id, title, meal_slots)
           values (pg_temp.id('fam'), 'Tacos', '{dinner}') returning id)
insert into ids select 'tacos', id from r;
with r as (insert into public.recipes (family_id, title, meal_slots)
           values (pg_temp.id('fam'), 'Ziti', '{dinner}') returning id)
insert into ids select 'ziti', id from r;
with r as (insert into public.recipes (family_id, title, meal_slots)
           values (pg_temp.id('fam'), 'Not on ballot', '{dinner}') returning id)
insert into ids select 'other', id from r;

with r as (insert into public.meal_weeks (family_id, week_start)
           values (pg_temp.id('fam'), '2027-01-03') returning id)
insert into ids select 'week', id from r;
insert into public.meal_week_options (family_id, meal_week_id, recipe_id, meal_slot)
values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), 'dinner'),
       (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('ziti'), 'dinner');

select throws_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), pg_temp.id('kid1'), 'dinner') $$,
  '42501', null, 'no voting while the ballot is a draft');

update public.meal_weeks set status = 'voting' where id = pg_temp.id('week');

select lives_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), pg_temp.id('kid1'), 'dinner') $$,
  'a parent can vote for a child on a shared device');
select lives_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), pg_temp.id('parent'), 'dinner') $$,
  'a parent votes for themselves');
select throws_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), pg_temp.id('parent'), 'dinner') $$,
  '23505', null, 'one vote per member per option');
select throws_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('other'), pg_temp.id('parent'), 'dinner') $$,
  '42501', null, 'cannot vote for a recipe that is not on the ballot');
select throws_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot, day_of_week)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('ziti'), pg_temp.id('parent'), 'dinner', 2) $$,
  '42501', null, 'votes are slot-level (no day_of_week)');
select is(
  (select vote_count from public.meal_week_option_tallies where recipe_id = pg_temp.id('tacos')),
  2, 'tally counts both votes');

-- Veto
update public.meal_week_options set vetoed_at = now(), veto_reason = 'allergy'
where recipe_id = pg_temp.id('ziti');
select throws_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('ziti'), pg_temp.id('kid2'), 'dinner') $$,
  '42501', null, 'vetoed options cannot be voted on');
update public.meal_week_options set vetoed_at = null, veto_reason = null
where recipe_id = pg_temp.id('ziti');

-- Child device session ------------------------------------------------------------
select pg_temp.as_child('kid2');
select is((select name from public.families), 'Vote Family', 'a child session reads its family');
select lives_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('ziti'), pg_temp.id('kid2'), 'dinner') $$,
  'a child votes for themselves');
select throws_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('ziti'), pg_temp.id('kid1'), 'dinner') $$,
  '42501', null, 'a child cannot vote for a sibling');
select throws_ok(
  $$ insert into public.recipes (family_id, title) values (pg_temp.id('fam'), 'Candy for dinner') $$,
  '42501', null, 'children cannot add recipes');
select throws_ok(
  $$ insert into public.meal_week_options (family_id, meal_week_id, recipe_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('other'), 'dinner') $$,
  '42501', null, 'children cannot change the ballot');
delete from public.meal_votes where member_id = pg_temp.id('kid1');
select is((select count(*)::int from public.meal_votes where member_id = pg_temp.id('kid1')), 1,
  'a child cannot remove a sibling''s vote');

-- Closing the ballot locks child votes
select pg_temp.as_user('a');
update public.meal_weeks set status = 'planned' where id = pg_temp.id('week');
select pg_temp.as_child('kid2');
delete from public.meal_votes where member_id = pg_temp.id('kid2');
select is((select count(*)::int from public.meal_votes where member_id = pg_temp.id('kid2')), 1,
  'a child cannot change votes after the ballot closes');
select throws_ok(
  $$ insert into public.meal_plan_entries (family_id, meal_week_id, plan_date, meal_slot, recipe_id)
     values (pg_temp.id('fam'), pg_temp.id('week'), '2027-01-04', 'dinner', pg_temp.id('tacos')) $$,
  '42501', null, 'children cannot set the plan');

select pg_temp.as_user('a');
select lives_ok(
  $$ insert into public.meal_plan_entries (family_id, meal_week_id, plan_date, meal_slot, recipe_id, vote_count)
     values (pg_temp.id('fam'), pg_temp.id('week'), '2027-01-04', 'dinner', pg_temp.id('tacos'), 2) $$,
  'parents set the plan');

-- Vote changes touch the week, so Realtime can announce removed votes
select pg_temp.as_user('a');
update public.meal_weeks set status = 'voting', updated_at = '2000-01-01' where id = pg_temp.id('week');
delete from public.meal_votes where member_id = pg_temp.id('kid2');
select ok((select updated_at > '2000-01-01' from public.meal_weeks where id = pg_temp.id('week')),
  'removing a vote touches its week');
update public.meal_weeks set updated_at = '2000-01-01' where id = pg_temp.id('week');
update public.meal_week_options set vetoed_at = now() where recipe_id = pg_temp.id('ziti');
select ok((select updated_at > '2000-01-01' from public.meal_weeks where id = pg_temp.id('week')),
  'changing an option touches its week');

-- Another family -------------------------------------------------------------------
select pg_temp.as_user('b');
insert into ids select 'fam_b', public.create_family('Other Family', 'Other');
with r as (insert into public.meal_weeks (family_id, week_start)
           values (pg_temp.id('fam_b'), '2027-01-03') returning id)
insert into ids select 'week_b', id from r;

select is((select count(*)::int from public.meal_votes), 0, 'other families see no votes');
select throws_ok(
  $$ insert into public.meal_week_options (family_id, meal_week_id, recipe_id, meal_slot)
     values (pg_temp.id('fam_b'), pg_temp.id('week_b'), pg_temp.id('tacos'), 'dinner') $$,
  '23503', null, 'composite keys block linking another family''s recipe');
select throws_ok(
  $$ insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
     values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), pg_temp.id('kid2'), 'dinner') $$,
  '42501', null, 'other parents cannot vote for this family''s children');

select * from finish();
rollback;
