-- Phase 2: "Our Stuff", the family's drawer of exact repeat buys
-- (docs/DATABASE.md: upc_catalog_cache, household_items).
--
-- Additions to the blueprint:
--   * household_items.needed_at / needed_by_member_id: "we're out", set by anyone.
--   * household_items.size, where_to_buy: shown on the card; the store product
--     link (store_product_cache_id) stays for grocer automation later.
--   * shopping_list_items.household_item_id: the list line for a household item,
--     so ticking it off records the purchase. Additive and nullable.
--   * household_items.upc is plain text (no FK), so a family can save a barcode
--     the catalog lookup didn't recognize.

-- ---------------------------------------------------------------------------
-- Global barcode cache: product facts only, never which family scanned it
-- ---------------------------------------------------------------------------

create table public.upc_catalog_cache (
  upc             text primary key check (upc ~ '^[0-9]{8,14}$'),   -- digits as scanned (UPC-A, EAN-13, EAN-8, GTIN-14)
  found           boolean not null default true,                    -- false caches a miss, so it isn't looked up again soon
  title           text,
  brand           text,
  category        text,
  image_url       text,
  size_or_specs   text,
  source          text not null check (source in ('open_food_facts', 'open_beauty_facts', 'open_products_facts', 'upcitemdb', 'none')),
  raw_lookup_json jsonb,
  fetched_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger upc_catalog_cache_updated_at before update on public.upc_catalog_cache
  for each row execute function private.set_updated_at();

alter table public.upc_catalog_cache enable row level security;
-- Readable by signed-in users; written only by the lookup endpoint (service role)
create policy upc_catalog_read on public.upc_catalog_cache for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- The family's products
-- ---------------------------------------------------------------------------

create table public.household_items (
  id                     uuid primary key default gen_random_uuid(),
  family_id              uuid not null references public.families (id) on delete cascade,
  upc                    text check (upc ~ '^[0-9]{8,14}$'),
  name                   text not null check (length(trim(name)) between 1 and 80),
  brand                  text,
  size                   text,                     -- "28 oz", "16×25×1"
  specs_note             text,                     -- "Pleated", "The purple one", "5W-30"
  category               text,
  where_to_buy           text,                     -- "Target"
  photo_url              text,                     -- storage path in household-photos, or a catalog image URL
  store_product_cache_id uuid,
  reorder_cadence_days   int check (reorder_cadence_days > 0),
  last_purchased_at      timestamptz,
  needed_at              timestamptz,              -- someone said "we're out"
  needed_by_member_id    uuid,
  created_by_member_id   uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  archived_at            timestamptz,
  unique (id, family_id),
  foreign key (store_product_cache_id, family_id) references public.store_product_cache (id, family_id),
  foreign key (needed_by_member_id, family_id) references public.family_members (id, family_id),
  foreign key (created_by_member_id, family_id) references public.family_members (id, family_id)
);
create index household_items_family_idx on public.household_items (family_id) where archived_at is null;
create index household_items_upc_idx on public.household_items (family_id, upc) where upc is not null;

create trigger household_items_updated_at before update on public.household_items
  for each row execute function private.set_updated_at();

alter table public.household_items enable row level security;
create policy household_items_read on public.household_items for select to authenticated
  using (private.is_family_member(family_id));
create policy household_items_parent_write on public.household_items for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

-- ---------------------------------------------------------------------------
-- Shopping list link
-- ---------------------------------------------------------------------------

alter table public.shopping_list_items
  add column household_item_id uuid,
  add foreign key (household_item_id, family_id)
    references public.household_items (id, family_id) on delete set null (household_item_id);
create index shopping_list_items_household_idx on public.shopping_list_items (household_item_id)
  where household_item_id is not null;

-- ---------------------------------------------------------------------------
-- "We're out": any family member can flag (or unflag) an item. It goes onto the
-- family's current shopping list right away when there is one; otherwise the
-- next list build picks it up.
-- ---------------------------------------------------------------------------

create function public.set_household_item_needed(p_item_id uuid, p_needed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.household_items;
  v_member_id uuid;
  v_list_id uuid;
begin
  select * into v_item from public.household_items where id = p_item_id and archived_at is null;
  if not found or not private.is_family_member(v_item.family_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select id into v_member_id from public.family_members
  where family_id = v_item.family_id and id in (select private.current_member_ids())
  limit 1;

  update public.household_items
  set needed_at = case when p_needed then coalesce(needed_at, now()) end,
      needed_by_member_id = case when p_needed then coalesce(needed_by_member_id, v_member_id) end
  where id = p_item_id;

  -- The current list: the newest open list from the last two weeks
  select id into v_list_id from public.shopping_lists
  where family_id = v_item.family_id
    and archived_at is null
    and status in ('draft', 'active')
    and created_at > now() - interval '14 days'
  order by created_at desc
  limit 1;

  if v_list_id is null then
    return;
  end if;

  if p_needed then
    if not exists (
      select 1 from public.shopping_list_items
      where shopping_list_id = v_list_id and household_item_id = p_item_id and not is_checked
    ) then
      insert into public.shopping_list_items
        (family_id, shopping_list_id, household_item_id, display_name, unit, category, notes, added_by_member_id)
      values (
        v_item.family_id, v_list_id, p_item_id,
        trim(coalesce(v_item.brand || ' ', '') || v_item.name),
        null, 'Our Stuff',
        concat_ws(' · ', v_item.size, v_item.where_to_buy),
        v_member_id
      );
    end if;
  else
    delete from public.shopping_list_items
    where shopping_list_id = v_list_id and household_item_id = p_item_id and not is_checked;
  end if;
end;
$$;

revoke execute on function public.set_household_item_needed(uuid, boolean) from public, anon;
grant execute on function public.set_household_item_needed(uuid, boolean) to authenticated;

-- Ticking a household item off the list records the purchase and clears "we're out"
create function private.record_household_purchase()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.household_item_id is not null and new.is_checked and not old.is_checked then
    update public.household_items
    set last_purchased_at = now(), needed_at = null, needed_by_member_id = null
    where id = new.household_item_id;
  end if;
  return null;
end;
$$;

create trigger shopping_list_items_record_purchase
  after update of is_checked on public.shopping_list_items
  for each row execute function private.record_household_purchase();

-- ---------------------------------------------------------------------------
-- Storage: private product photos at household-photos/<family_id>/<file>
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('household-photos', 'household-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "members read household photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'household-photos'
         and private.is_family_member(private.try_uuid((storage.foldername(name))[1])));
create policy "parents upload household photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'household-photos'
              and private.is_family_parent(private.try_uuid((storage.foldername(name))[1])));
create policy "parents delete household photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'household-photos'
         and private.is_family_parent(private.try_uuid((storage.foldername(name))[1])));

-- Live: "we're out" changes refresh other devices like votes and lists do
alter publication supabase_realtime add table public.household_items;
