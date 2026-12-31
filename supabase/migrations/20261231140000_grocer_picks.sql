-- Better store picks: a family's "usual" product can be remembered for any
-- list item, not only ones matched to a canonical ingredient (e.g. a typed-in
-- "Kemps milk", or an Our Stuff item). Addition to docs/DATABASE.md.

-- Normalized item name ("kemps milk") or "household:<id>" for Our Stuff items
alter table public.store_product_cache add column item_key text;

alter table public.store_product_cache drop constraint store_product_cache_check;
alter table public.store_product_cache add constraint store_product_cache_check
  check (canonical_ingredient_id is not null or upc is not null or item_key is not null);

create unique index store_product_cache_item_key_uq
  on public.store_product_cache (family_id, provider, item_key) where item_key is not null;
