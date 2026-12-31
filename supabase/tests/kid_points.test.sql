-- Kids' points come only from triggers, pay once, are taken back when undone,
-- and never go to parents. Cooking asks follow the approve -> cooked flow.
-- Run with: npm run db:test
begin;
select plan(16);

insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-00000000000a', 'pts-a@test.local', 'authenticated', 'authenticated');

create temp table ids (key text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.id(p_key text) returns uuid language sql as $$
  select id from ids where key = p_key
$$;
create function pg_temp.points(p_kind text) returns int language sql as $$
  select coalesce(sum(points), 0)::int from public.kid_points where member_id = pg_temp.id('kid') and kind = p_kind
$$;
grant execute on function pg_temp.points(text) to authenticated;

create function pg_temp.as_parent() returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'a0000000-0000-4000-8000-00000000000a', 'role', 'authenticated')::text, true);
end $$;

select pg_temp.as_parent();
insert into ids select 'fam', public.create_family('Points Family', 'A');
insert into ids select 'parent', id from public.family_members where user_id = auth.uid();
insert into public.family_members (family_id, role, display_name) values (pg_temp.id('fam'), 'child', 'Kid');
insert into ids select 'kid', id from public.family_members where family_id = pg_temp.id('fam') and role = 'child';

-- Setup as the database owner: two recipes on an open ballot, a meal today,
-- a meal last week, and an Our Stuff item
reset role;
insert into public.recipes (family_id, title) values (pg_temp.id('fam'), 'Tacos'), (pg_temp.id('fam'), 'Soup');
insert into ids select 'tacos', id from public.recipes where family_id = pg_temp.id('fam') and title = 'Tacos';
insert into ids select 'soup', id from public.recipes where family_id = pg_temp.id('fam') and title = 'Soup';
insert into public.meal_weeks (family_id, week_start, status) values (pg_temp.id('fam'), current_date, 'voting');
insert into ids select 'week', id from public.meal_weeks where family_id = pg_temp.id('fam');
insert into public.meal_week_options (family_id, meal_week_id, recipe_id, meal_slot)
values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), 'dinner'),
       (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('soup'), 'dinner');
insert into public.meal_plan_entries (family_id, meal_week_id, plan_date, meal_slot, recipe_id)
values (pg_temp.id('fam'), pg_temp.id('week'), current_date + 1, 'dinner', pg_temp.id('tacos')),
       (pg_temp.id('fam'), pg_temp.id('week'), current_date - 3, 'dinner', pg_temp.id('soup'));
insert into ids select 'upcoming', id from public.meal_plan_entries where family_id = pg_temp.id('fam') and plan_date = current_date + 1;
insert into ids select 'past', id from public.meal_plan_entries where family_id = pg_temp.id('fam') and plan_date = current_date - 3;
insert into public.household_items (family_id, name) values (pg_temp.id('fam'), 'Shampoo');
insert into ids select 'shampoo', id from public.household_items where family_id = pg_temp.id('fam');

-- Voting: once per week, however many picks
select pg_temp.as_parent();
insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), pg_temp.id('kid'), 'dinner'),
       (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('soup'), pg_temp.id('kid'), 'dinner');
select is(pg_temp.points('vote'), 5, 'voting in a week earns 5 points once');
delete from public.meal_votes where member_id = pg_temp.id('kid') and recipe_id = pg_temp.id('soup');
select is(pg_temp.points('vote'), 5, 'removing one pick keeps them');
delete from public.meal_votes where member_id = pg_temp.id('kid');
select is(pg_temp.points('vote'), 0, 'removing every vote takes them back');
insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
values (pg_temp.id('fam'), pg_temp.id('week'), pg_temp.id('tacos'), pg_temp.id('parent'), 'dinner');
select is((select count(*)::int from public.kid_points where member_id = pg_temp.id('parent')), 0, 'parents don''t earn points');

-- Rating
insert into public.meal_ratings (family_id, meal_plan_entry_id, recipe_id, member_id, stars)
values (pg_temp.id('fam'), pg_temp.id('past'), pg_temp.id('soup'), pg_temp.id('kid'), 4);
select is(pg_temp.points('rating'), 2, 'rating a meal earns 2');
update public.meal_ratings set stars = 5 where member_id = pg_temp.id('kid');
select is(pg_temp.points('rating'), 2, 'changing the stars doesn''t pay again');

-- "We're out", credited to the kid using the parent's device
select public.set_household_item_needed(pg_temp.id('shampoo'), true, pg_temp.id('kid'));
select is(pg_temp.points('restock'), 3, 'saying we''re out earns 3');
select public.set_household_item_needed(pg_temp.id('shampoo'), false, pg_temp.id('kid'));
select public.set_household_item_needed(pg_temp.id('shampoo'), true, pg_temp.id('kid'));
select is(pg_temp.points('restock'), 3, 'toggling it again the same day doesn''t pay again');

-- Cooking asks
select lives_ok(
  $$ insert into public.cook_requests (family_id, meal_plan_entry_id, member_id)
     values (pg_temp.id('fam'), pg_temp.id('upcoming'), pg_temp.id('kid')) $$,
  'a kid asks to help cook an upcoming meal');
select throws_ok(
  $$ insert into public.cook_requests (family_id, meal_plan_entry_id, member_id)
     values (pg_temp.id('fam'), pg_temp.id('past'), pg_temp.id('kid')) $$,
  '42501', null, 'but not a meal that already happened');
select throws_ok(
  $$ insert into public.cook_requests (family_id, meal_plan_entry_id, member_id)
     values (pg_temp.id('fam'), pg_temp.id('upcoming'), pg_temp.id('parent')) $$,
  '42501', null, 'asks are for kids');

update public.cook_requests set status = 'approved' where member_id = pg_temp.id('kid');
select is(pg_temp.points('cooking'), 0, 'approval alone earns nothing');
update public.cook_requests set status = 'cooked' where member_id = pg_temp.id('kid');
select is(pg_temp.points('cooking'), 20, 'cooking it earns 20');
update public.cook_requests set status = 'not_cooked' where member_id = pg_temp.id('kid');
select is(pg_temp.points('cooking'), 0, 'a parent can take that back');

select throws_ok(
  $$ insert into public.kid_points (family_id, member_id, kind, points, source_key, label)
     values (pg_temp.id('fam'), pg_temp.id('kid'), 'cooking', 1000, 'x', 'free points') $$,
  '42501', null, 'points can''t be written directly');
select is((select sum(points)::int from public.kid_points), 5, 'the ledger holds rating and restock points only');

select * from finish();
rollback;
