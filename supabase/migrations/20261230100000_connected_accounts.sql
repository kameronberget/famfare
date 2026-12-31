-- Phase 2 groundwork: parents connect their Google or Microsoft accounts
-- (Gmail, Outlook.com, Microsoft 365) so Famfare can scan mail for family events
-- and sync their calendars. Addition to docs/DATABASE.md.
--
-- One row per connected account. A parent may connect several (work 365 and a
-- personal Gmail, say). OAuth tokens never sit in this table: they live in
-- Supabase Vault, and token_secret_id points at the secret. Only the server
-- (service role) writes rows or reads tokens; parents see their own rows.

create table public.connected_accounts (
  id                      uuid primary key default gen_random_uuid(),
  family_id               uuid not null references public.families (id) on delete cascade,
  member_id               uuid not null,
  user_id                 uuid not null references auth.users (id) on delete cascade,
  provider                text not null check (provider in ('google', 'microsoft')),
  -- google: Gmail / Workspace; microsoft_personal: Outlook.com, Hotmail, Live;
  -- microsoft_work: Microsoft 365 work or school
  account_type            text not null check (account_type in ('google', 'microsoft_personal', 'microsoft_work')),
  -- The provider's stable subject id for this account
  external_account_id     text not null,
  email                   text not null,
  display_name            text,
  -- Granted scopes; Google lets people untick mail or calendar on the consent screen
  scopes                  text[] not null default '{}',
  token_secret_id         uuid,
  access_token_expires_at timestamptz,
  status                  text not null default 'active' check (status in ('active', 'needs_reconnect')),
  last_error              text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (user_id, provider, external_account_id),
  foreign key (member_id, family_id) references public.family_members (id, family_id) on delete cascade
);
create index connected_accounts_family_idx on public.connected_accounts (family_id);

create trigger connected_accounts_updated_at before update on public.connected_accounts
  for each row execute function private.set_updated_at();

alter table public.connected_accounts enable row level security;

-- Parents see and disconnect only their own accounts. Inserts and updates come
-- from the OAuth callback through the service role.
create policy connected_accounts_own_read on public.connected_accounts for select to authenticated
  using (user_id = (select auth.uid()));
create policy connected_accounts_own_delete on public.connected_accounts for delete to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update on public.connected_accounts from anon, authenticated;

-- Deleting a row (directly, or by family / member / user cascade) removes its tokens
create function private.delete_connected_account_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.token_secret_id is not null then
    delete from vault.secrets where id = old.token_secret_id;
  end if;
  return old;
end $$;

create trigger connected_accounts_delete_secret after delete on public.connected_accounts
  for each row execute function private.delete_connected_account_secret();

-- Server-only token access. Exposed in public so the service role can call them
-- over the API; execute is revoked from everyone else below.
create function public.set_connected_account_tokens(p_account_id uuid, p_tokens text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
begin
  select token_secret_id into v_secret_id from public.connected_accounts where id = p_account_id for update;
  if not found then
    raise exception 'connected account % not found', p_account_id;
  end if;
  if v_secret_id is null then
    v_secret_id := vault.create_secret(p_tokens, 'connected_account:' || p_account_id::text);
    update public.connected_accounts set token_secret_id = v_secret_id where id = p_account_id;
  else
    perform vault.update_secret(v_secret_id, p_tokens);
  end if;
end $$;

create function public.get_connected_account_tokens(p_account_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.decrypted_secret
  from public.connected_accounts a
  join vault.decrypted_secrets s on s.id = a.token_secret_id
  where a.id = p_account_id
$$;

revoke execute on function public.set_connected_account_tokens(uuid, text) from public, anon, authenticated;
revoke execute on function public.get_connected_account_tokens(uuid) from public, anon, authenticated;
grant execute on function public.set_connected_account_tokens(uuid, text) to service_role;
grant execute on function public.get_connected_account_tokens(uuid) to service_role;
revoke execute on function private.delete_connected_account_secret() from public, anon, authenticated;
