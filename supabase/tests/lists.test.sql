-- Shopping lists and pantry memory. Run with: npm run db:test
begin;
select plan(11);

insert into auth.users (id, email, aud, role) values
  ('40000000-0000-4000-8000-00000000000a', 'list-a@test.local', 'authenticated', 'authenticated'),
  ('40000000-0000-4000-8000-00000000000b', 'list-b@test.local', 'authenticated', 'authenticated');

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
      when 'a' then '40000000-0000-4000-8000-00000000000a'
      when 'b' then '40000000-0000-4000-8000-00000000000b' end,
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

-- Family A with a child, a list and an item ---------------------------------------
select pg_temp.as_user('a');
insert into ids select 'fam', public.create_family('List Family', 'Parent');
with r as (insert into public.family_members (family_id, role, display_name)
           values (pg_temp.id('fam'), 'child', 'Kid') returning id)
insert into ids select 'kid', id from r;
with r as (insert into public.shopping_lists (family_id, name, status)
           values (pg_temp.id('fam'), 'Week of Jan 3', 'active') returning id)
insert into ids select 'list', id from r;
with r as (insert into public.shopping_list_items (family_id, shopping_list_id, display_name)
           values (pg_temp.id('fam'), pg_temp.id('list'), 'milk') returning id)
insert into ids select 'item', id from r;

select lives_ok(
  $$ insert into public.pantry_items (family_id, kind, display_name) values (pg_temp.id('fam'), 'staple', 'milk') $$,
  'parents add pantry items');
select throws_ok(
  $$ insert into public.pantry_items (family_id, kind, display_name) values (pg_temp.id('fam'), 'always_have', 'Milk') $$,
  '23505', null, 'pantry item names are unique per family');

-- Live lists: item changes touch the list
update public.shopping_lists set updated_at = '2000-01-01' where id = pg_temp.id('list');
delete from public.shopping_list_items where display_name = 'nothing';
insert into public.shopping_list_items (family_id, shopping_list_id, display_name)
values (pg_temp.id('fam'), pg_temp.id('list'), 'bread');
select ok((select updated_at > '2000-01-01' from public.shopping_lists where id = pg_temp.id('list')),
  'adding an item touches its list');
update public.shopping_lists set updated_at = '2000-01-01' where id = pg_temp.id('list');
delete from public.shopping_list_items where display_name = 'bread';
select ok((select updated_at > '2000-01-01' from public.shopping_lists where id = pg_temp.id('list')),
  'removing an item touches its list');

-- Child: reads the list and checks items off, nothing else ---------------------------
select pg_temp.as_child('kid');
select is((select count(*)::int from public.shopping_list_items), 1, 'a child reads the list');
select is((select count(*)::int from public.pantry_items), 1, 'a child reads the pantry');
select lives_ok($$ select public.set_list_item_checked(pg_temp.id('item'), true) $$, 'a child checks items off');
select is((select is_checked from public.shopping_list_items where id = pg_temp.id('item')), true,
  'the check-off is saved');

update public.shopping_list_items set already_have = true where id = pg_temp.id('item');
select is((select already_have from public.shopping_list_items where id = pg_temp.id('item')), false,
  'a child cannot change other item fields');
select throws_ok(
  $$ insert into public.shopping_list_items (family_id, shopping_list_id, display_name)
     values (pg_temp.id('fam'), pg_temp.id('list'), 'candy') $$,
  '42501', null, 'a child cannot add items');

-- Another family -------------------------------------------------------------------
select pg_temp.as_user('b');
select public.create_family('Other Family', 'Other');
select throws_ok($$ select public.set_list_item_checked(pg_temp.id('item'), false) $$,
  '42501', null, 'other families cannot check off this list');

select * from finish();
rollback;
