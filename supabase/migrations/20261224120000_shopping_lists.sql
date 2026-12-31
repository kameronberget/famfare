-- Step 4: pantry memory, child check-off, and live shared lists.

-- ---------------------------------------------------------------------------
-- pantry_items (addition to docs/DATABASE.md): the family's pantry memory.
--   staple       - added to every generated list ("milk, eggs, bananas")
--   always_have  - pre-marked "already have" when a recipe needs it ("salt, olive oil")
-- families.settings is reserved for UI preferences, so this is its own table.
-- ---------------------------------------------------------------------------

create table public.pantry_items (
  id                      uuid primary key default gen_random_uuid(),
  family_id               uuid not null references public.families (id) on delete cascade,
  kind                    text not null check (kind in ('staple', 'always_have')),
  canonical_ingredient_id uuid references public.canonical_ingredients (id),
  display_name            text not null check (length(trim(display_name)) between 1 and 80),
  category                text,
  quantity                numeric(10, 3) check (quantity > 0),   -- staples only
  unit                    text,
  created_by_member_id    uuid,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  foreign key (created_by_member_id, family_id) references public.family_members (id, family_id)
);
create unique index pantry_items_name_uq on public.pantry_items (family_id, lower(display_name));
create index pantry_items_family_idx on public.pantry_items (family_id, kind);

create trigger pantry_items_updated_at before update on public.pantry_items
  for each row execute function private.set_updated_at();

alter table public.pantry_items enable row level security;
create policy pantry_items_read on public.pantry_items for select to authenticated
  using (private.is_family_member(family_id));
create policy pantry_items_parent_write on public.pantry_items for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

-- ---------------------------------------------------------------------------
-- Check-off: any family member (including children) can tick items in the
-- store. Column-level rules can't distinguish parents from children, so this
-- goes through an RPC; every other list change stays parent-only.
-- ---------------------------------------------------------------------------

create function public.set_list_item_checked(p_item_id uuid, p_checked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
begin
  select family_id into v_family_id from public.shopping_list_items where id = p_item_id;

  if v_family_id is null or not private.is_family_member(v_family_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  update public.shopping_list_items set is_checked = p_checked where id = p_item_id;
end;
$$;

revoke execute on function public.set_list_item_checked(uuid, boolean) from public, anon;
grant execute on function public.set_list_item_checked(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Live lists: item changes touch their list, and clients watch shopping_lists
-- (filtered to their family), as with meal_weeks.
-- ---------------------------------------------------------------------------

create function private.touch_shopping_list()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.shopping_lists
  set updated_at = now()
  where id = coalesce(new.shopping_list_id, old.shopping_list_id);
  return null;
end;
$$;

create trigger shopping_list_items_touch_list
  after insert or update or delete on public.shopping_list_items
  for each row execute function private.touch_shopping_list();

alter publication supabase_realtime add table public.shopping_lists;
