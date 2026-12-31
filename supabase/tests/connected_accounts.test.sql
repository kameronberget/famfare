-- Connected email/calendar accounts are private to their parent, and their
-- tokens stay in Vault where only the service role can read them.
-- Run with: npm run db:test
begin;
select plan(8);

insert into auth.users (id, email, aud, role) values
  ('60000000-0000-4000-8000-00000000000a', 'conn-a@test.local', 'authenticated', 'authenticated'),
  ('60000000-0000-4000-8000-00000000000c', 'conn-c@test.local', 'authenticated', 'authenticated');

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
      when 'a' then '60000000-0000-4000-8000-00000000000a'
      when 'c' then '60000000-0000-4000-8000-00000000000c' end,
    'role', 'authenticated')::text, true);
end $$;

-- Parent A with co-parent C in the same family
select pg_temp.as_user('a');
insert into ids (key, id) select 'fam', public.create_family('Conn Family', 'A');
insert into ids (key, id) select 'member_a', id from public.family_members where user_id = auth.uid();
insert into ids (key, code) select 'invite', public.create_family_invite(pg_temp.id('fam'));
select pg_temp.as_user('c');
select public.accept_family_invite((select code from ids where key = 'invite'), 'C');

select throws_ok(
  $$ insert into public.connected_accounts (family_id, member_id, user_id, provider, account_type, external_account_id, email)
     values (pg_temp.id('fam'), pg_temp.id('member_a'), '60000000-0000-4000-8000-00000000000a', 'google', 'google', 'g', 'a@gmail.com') $$,
  '42501', null, 'parents cannot insert accounts directly');

-- The OAuth callback saves accounts with the service role
reset role;
set local role service_role;
with inserted as (
  insert into public.connected_accounts (family_id, member_id, user_id, provider, account_type, external_account_id, email)
  values (pg_temp.id('fam'), pg_temp.id('member_a'), '60000000-0000-4000-8000-00000000000a', 'google', 'google', 'g-1', 'a@gmail.com')
  returning id
)
insert into ids (key, id) select 'acct', id from inserted;
select lives_ok(
  $$ select public.set_connected_account_tokens(pg_temp.id('acct'), '{"refresh_token":"r1","access_token":"a1"}') $$,
  'the server stores tokens in Vault');
select is(public.get_connected_account_tokens(pg_temp.id('acct')), '{"refresh_token":"r1","access_token":"a1"}',
  'the server reads them back');

select pg_temp.as_user('a');
select is((select count(*)::int from public.connected_accounts), 1, 'a parent sees their own account');
select throws_ok(
  $$ select public.get_connected_account_tokens(pg_temp.id('acct')) $$,
  '42501', null, 'parents cannot read tokens');

select pg_temp.as_user('c');
select is((select count(*)::int from public.connected_accounts), 0, 'a co-parent cannot see it');

select pg_temp.as_user('a');
create temp table secret_ref as select token_secret_id from public.connected_accounts;
delete from public.connected_accounts;
select is((select count(*)::int from public.connected_accounts), 0, 'a parent disconnects their account');
reset role;
select is((select count(*)::int from vault.secrets where id = (select token_secret_id from secret_ref)), 0,
  'disconnecting deletes the tokens');

select * from finish();
rollback;
