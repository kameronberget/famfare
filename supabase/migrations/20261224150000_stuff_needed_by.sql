-- "We're out" on a shared family device: credit the child who said it.
-- The session belongs to the parent, so the caller may name the member using
-- the device; it's accepted under the same rule as voting for a child
-- (private.can_vote_as: yourself, or a child in your family when you're a parent).

drop function public.set_household_item_needed(uuid, boolean);

create function public.set_household_item_needed(p_item_id uuid, p_needed boolean, p_as_member uuid default null)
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

  if p_as_member is not null and private.can_vote_as(p_as_member, v_item.family_id) then
    v_member_id := p_as_member;
  else
    select id into v_member_id from public.family_members
    where family_id = v_item.family_id and id in (select private.current_member_ids())
    limit 1;
  end if;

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

revoke execute on function public.set_household_item_needed(uuid, boolean, uuid) from public, anon;
grant execute on function public.set_household_item_needed(uuid, boolean, uuid) to authenticated;
