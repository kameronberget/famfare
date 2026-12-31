-- Chores: kids earn a chore's points only on the days it's theirs, pool chores
-- pay one kid per day, undoing takes the points back, and only parents manage
-- chores. Run with: npm run db:test
begin;
select plan(12);

insert into auth.users (id, email, aud, role) values
  ('b0000000-0000-4000-8000-00000000000a', 'chore-a@test.local', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-00000000000b', 'chore-b@test.local', 'authenticated', 'authenticated');

create temp table ids (key text primary key, id uuid);
grant all on ids to authenticated;

create function pg_temp.id(p_key text) returns uuid language sql as $$
  select id from ids where key = p_key
$$;
create function pg_temp.points(p_kid text) returns int language sql as $$
  select coalesce(sum(points), 0)::int from public.kid_points where member_id = pg_temp.id(p_kid) and kind = 'chore'
$$;
grant execute on function pg_temp.points(text) to authenticated;
-- Today in the family's timezone (the default, America/Chicago)
create function pg_temp.today() returns date language sql as $$
  select (now() at time zone 'America/Chicago')::date
$$;
grant execute on function pg_temp.today() to authenticated;

create function pg_temp.as_user(p_key text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', case p_key
      when 'a' then 'b0000000-0000-4000-8000-00000000000a'
      when 'b' then 'b0000000-0000-4000-8000-00000000000b' end,
    'role', 'authenticated')::text, true);
end $$;

select pg_temp.as_user('a');
insert into ids select 'fam', public.create_family('Chore Family', 'A');
insert into public.family_members (family_id, role, display_name)
values (pg_temp.id('fam'), 'child', 'Emma'), (pg_temp.id('fam'), 'child', 'Jack');
insert into ids select 'emma', id from public.family_members where family_id = pg_temp.id('fam') and display_name = 'Emma';
insert into ids select 'jack', id from public.family_members where family_id = pg_temp.id('fam') and display_name = 'Jack';

-- Feed the animals: Emma today only, Jack every other day. Sweeping: a pool chore, every day.
insert into public.chores (family_id, title, points, kind) values (pg_temp.id('fam'), 'Feed the animals', 5, 'assigned');
insert into ids select 'feed', id from public.chores where family_id = pg_temp.id('fam') and title = 'Feed the animals';
insert into public.chore_assignments (family_id, chore_id, member_id, days)
values (pg_temp.id('fam'), pg_temp.id('feed'), pg_temp.id('emma'), array[extract(dow from pg_temp.today())::smallint]),
       (pg_temp.id('fam'), pg_temp.id('feed'), pg_temp.id('jack'),
        (select array_agg(d::smallint) from generate_series(0, 6) d where d <> extract(dow from pg_temp.today())));
insert into public.chores (family_id, title, points, kind) values (pg_temp.id('fam'), 'Sweep', 10, 'pool');
insert into ids select 'sweep', id from public.chores where family_id = pg_temp.id('fam') and title = 'Sweep';

-- Assigned chore
select is(pg_temp.points('emma'), 0, 'no points before the chore is marked done');
select lives_ok(
  $$ insert into public.chore_completions (family_id, chore_id, member_id, due_date)
     values (pg_temp.id('fam'), pg_temp.id('feed'), pg_temp.id('emma'), pg_temp.today()) $$,
  'Emma marks today''s chore done');
select is(pg_temp.points('emma'), 5, 'and earns its points');
select throws_ok(
  $$ insert into public.chore_completions (family_id, chore_id, member_id, due_date)
     values (pg_temp.id('fam'), pg_temp.id('feed'), pg_temp.id('jack'), pg_temp.today()) $$,
  '42501', null, 'Jack can''t do it on a day that isn''t his');
select lives_ok(
  $$ insert into public.chore_completions (family_id, chore_id, member_id, due_date)
     values (pg_temp.id('fam'), pg_temp.id('feed'), pg_temp.id('jack'), pg_temp.today() - 1) $$,
  'a parent marks Jack''s chore from yesterday');
select throws_ok(
  $$ insert into public.chore_completions (family_id, chore_id, member_id, due_date)
     values (pg_temp.id('fam'), pg_temp.id('feed'), pg_temp.id('jack'), pg_temp.today() - 13) $$,
  '42501', null, 'but not from more than a week ago');

-- Pool chore: one kid per day
insert into public.chore_completions (family_id, chore_id, member_id, due_date)
values (pg_temp.id('fam'), pg_temp.id('sweep'), pg_temp.id('jack'), pg_temp.today());
select throws_ok(
  $$ insert into public.chore_completions (family_id, chore_id, member_id, due_date)
     values (pg_temp.id('fam'), pg_temp.id('sweep'), pg_temp.id('emma'), pg_temp.today()) $$,
  '23505', null, 'a pool chore pays only the first kid that day');
select is(pg_temp.points('jack'), 15, 'Jack has his chore and the pool chore');

-- Undo
delete from public.chore_completions where member_id = pg_temp.id('emma');
select is(pg_temp.points('emma'), 0, 'undoing takes the points back');

-- Parents manage chores; other families can't touch them
select pg_temp.as_user('b');
select public.create_family('Other', 'B');
select is((select count(*)::int from public.chores), 0, 'another family can''t see the chores');
update public.chores set points = 100;
select pg_temp.as_user('a');
select is((select points from public.chores where id = pg_temp.id('feed')), 5, 'or change them');
select throws_ok(
  $$ update public.chore_completions set member_id = pg_temp.id('emma') $$,
  '42501', null, 'completions can''t be edited, only added or undone');

select * from finish();
rollback;
