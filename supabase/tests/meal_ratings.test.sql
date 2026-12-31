-- Meal ratings: family members rate meals from the last 7 days as themselves
-- (a parent's device can rate as a child), never another family's meals, and
-- only the stars can change. Run with: npm run db:test
begin;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('90000000-0000-4000-8000-00000000000a', 'rate-a@test.local', 'authenticated', 'authenticated'),
  ('90000000-0000-4000-8000-00000000000b', 'rate-b@test.local', 'authenticated', 'authenticated');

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
      when 'a' then '90000000-0000-4000-8000-00000000000a'
      when 'b' then '90000000-0000-4000-8000-00000000000b' end,
    'role', 'authenticated')::text, true);
end $$;

select pg_temp.as_user('a');
insert into ids select 'fam', public.create_family('Rate Family', 'A');
insert into ids select 'parent', id from public.family_members where user_id = auth.uid();
insert into public.family_members (family_id, role, display_name) values (pg_temp.id('fam'), 'child', 'Kid');
insert into ids select 'kid', id from public.family_members where family_id = pg_temp.id('fam') and role = 'child';

-- Setup as the database owner: a recipe, a planned week, a meal from
-- yesterday and one from 10 days ago
reset role;
insert into public.recipes (family_id, title) values (pg_temp.id('fam'), 'Tacos');
insert into ids select 'tacos', id from public.recipes where family_id = pg_temp.id('fam');
insert into public.meal_weeks (family_id, week_start, status) values (pg_temp.id('fam'), current_date - 14, 'planned');
insert into ids select 'week', id from public.meal_weeks where family_id = pg_temp.id('fam');
insert into public.meal_plan_entries (family_id, meal_week_id, plan_date, meal_slot, recipe_id)
values (pg_temp.id('fam'), pg_temp.id('week'), current_date - 1, 'dinner', pg_temp.id('tacos')),
       (pg_temp.id('fam'), pg_temp.id('week'), current_date - 10, 'dinner', pg_temp.id('tacos'));
insert into ids select 'recent', id from public.meal_plan_entries where plan_date = current_date - 1 and family_id = pg_temp.id('fam');
insert into ids select 'old', id from public.meal_plan_entries where plan_date = current_date - 10 and family_id = pg_temp.id('fam');

select pg_temp.as_user('a');
select lives_ok(
  $$ insert into public.meal_ratings (family_id, meal_plan_entry_id, recipe_id, member_id, stars)
     values (pg_temp.id('fam'), pg_temp.id('recent'), pg_temp.id('tacos'), pg_temp.id('parent'), 4) $$,
  'a parent rates yesterday''s dinner');
select lives_ok(
  $$ insert into public.meal_ratings (family_id, meal_plan_entry_id, recipe_id, member_id, stars)
     values (pg_temp.id('fam'), pg_temp.id('recent'), pg_temp.id('tacos'), pg_temp.id('kid'), 5) $$,
  'a kid rates it on the parent''s device');
select throws_ok(
  $$ insert into public.meal_ratings (family_id, meal_plan_entry_id, recipe_id, member_id, stars)
     values (pg_temp.id('fam'), pg_temp.id('old'), pg_temp.id('tacos'), pg_temp.id('parent'), 3) $$,
  '42501', null, 'meals older than a week can''t be rated');
select throws_ok(
  $$ insert into public.meal_ratings (family_id, meal_plan_entry_id, recipe_id, member_id, stars)
     values (pg_temp.id('fam'), pg_temp.id('recent'), pg_temp.id('tacos'), pg_temp.id('parent'), 6) $$,
  '23514', null, 'stars run 1 to 5');

select lives_ok(
  $$ update public.meal_ratings set stars = 2 where member_id = pg_temp.id('parent') $$,
  'a member changes their stars');
select throws_ok(
  $$ update public.meal_ratings set member_id = pg_temp.id('kid') where member_id = pg_temp.id('parent') $$,
  '42501', null, 'but nothing else about the rating');

select pg_temp.as_user('b');
select public.create_family('Other', 'B');
insert into ids select 'other_parent', id from public.family_members where user_id = auth.uid();
select is((select count(*)::int from public.meal_ratings), 0, 'another family can''t see the ratings');
select throws_ok(
  $$ insert into public.meal_ratings (family_id, meal_plan_entry_id, recipe_id, member_id, stars)
     values (pg_temp.id('fam'), pg_temp.id('recent'), pg_temp.id('tacos'), pg_temp.id('other_parent'), 1) $$,
  null, null, 'or rate the family''s meals');

select pg_temp.as_user('a');
select is((select array_agg(stars order by stars) from public.meal_ratings), array[2, 5]::smallint[], 'the family sees both ratings');

select * from finish();
rollback;
