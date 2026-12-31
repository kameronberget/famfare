-- Our Stuff: household items, "we're out", and purchases. Run with: npm run db:test
begin;
select plan(14);

insert into auth.users (id, email, aud, role) values
  ('60000000-0000-4000-8000-00000000000a', 'stuff-a@test.local', 'authenticated', 'authenticated'),
  ('60000000-0000-4000-8000-00000000000b', 'stuff-b@test.local', 'authenticated', 'authenticated');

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
      when 'a' then '60000000-0000-4000-8000-00000000000a'
      when 'b' then '60000000-0000-4000-8000-00000000000b' end,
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

select pg_temp.as_user('a');
insert into ids select 'fam', public.create_family('Stuff Family', 'Parent');
with r as (insert into public.family_members (family_id, role, display_name)
           values (pg_temp.id('fam'), 'child', 'Kid') returning id)
insert into ids select 'kid', id from r;
with r as (insert into public.household_items (family_id, name, size, where_to_buy, reorder_cadence_days)
           values (pg_temp.id('fam'), 'Furnace filter', '16×25×1', 'Target', 90) returning id)
insert into ids select 'filter', id from r;
with r as (insert into public.shopping_lists (family_id, name, status)
           values (pg_temp.id('fam'), 'This week', 'active') returning id)
insert into ids select 'list', id from r;

select throws_ok(
  $$ insert into public.upc_catalog_cache (upc, source) values ('012345678905', 'manual') $$,
  null, null, 'only the lookup service writes the barcode cache');

-- A child flags "we're out"
select pg_temp.as_child('kid');
select is((select count(*)::int from public.household_items), 1, 'a child sees the family''s stuff');
select throws_ok(
  $$ insert into public.household_items (family_id, name) values (pg_temp.id('fam'), 'Candy') $$,
  '42501', null, 'a child cannot add items');
select lives_ok($$ select public.set_household_item_needed(pg_temp.id('filter'), true) $$, 'a child can say we''re out');
select ok((select needed_at is not null from public.household_items where id = pg_temp.id('filter')), 'the item is marked needed');
select is(
  (select display_name from public.shopping_list_items where household_item_id = pg_temp.id('filter')),
  'Furnace filter', 'it lands on the current shopping list');
select lives_ok($$ select public.set_household_item_needed(pg_temp.id('filter'), true) $$, 'flagging twice is harmless');
select is((select count(*)::int from public.shopping_list_items where household_item_id = pg_temp.id('filter')), 1,
  'and does not add a second line');

-- Ticking it off records the purchase
select lives_ok(
  $$ select public.set_list_item_checked(
       (select id from public.shopping_list_items where household_item_id = pg_temp.id('filter')), true) $$,
  'the item is checked off in the store');
select ok(
  (select needed_at is null and last_purchased_at is not null from public.household_items where id = pg_temp.id('filter')),
  'checking it off records the purchase and clears we''re out');

-- Unflagging removes an unchecked line
select pg_temp.as_user('a');
select public.set_household_item_needed(pg_temp.id('filter'), true);
select public.set_household_item_needed(pg_temp.id('filter'), false);
select is(
  (select count(*)::int from public.shopping_list_items where household_item_id = pg_temp.id('filter') and not is_checked),
  0, 'taking it back removes it from the list');

-- On a shared device, the parent's session can credit the child using it
select pg_temp.as_user('a');
update public.household_items set needed_at = null, needed_by_member_id = null where id = pg_temp.id('filter');
select public.set_household_item_needed(pg_temp.id('filter'), true, pg_temp.id('kid'));
select is((select needed_by_member_id from public.household_items where id = pg_temp.id('filter')), pg_temp.id('kid'),
  'a parent session credits the child on the device');
update public.household_items set needed_at = null, needed_by_member_id = null where id = pg_temp.id('filter');

-- Another family
select pg_temp.as_user('b');
select public.create_family('Other', 'Other');
select throws_ok($$ select public.set_household_item_needed(pg_temp.id('filter'), true) $$,
  '42501', null, 'other families cannot flag this family''s stuff');
select pg_temp.as_child('kid');
select public.set_household_item_needed(pg_temp.id('filter'), true, '60000000-0000-4000-8000-00000000000a'::uuid);
select isnt((select needed_by_member_id from public.household_items where id = pg_temp.id('filter')),
  '60000000-0000-4000-8000-00000000000a'::uuid, 'a child cannot credit someone else');

select * from finish();
rollback;
