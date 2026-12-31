-- Live ballots: any change to a week's votes or options touches the week's row.
--
-- Realtime can't filter DELETE events by family (and doesn't apply RLS to them),
-- so clients watch meal_weeks, filtered to their family, instead of the vote and
-- option tables directly. Removing a vote then reaches every family device.

create function private.touch_meal_week()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.meal_weeks
  set updated_at = now()
  where id = coalesce(new.meal_week_id, old.meal_week_id);
  return null;
end;
$$;

create trigger meal_votes_touch_week
  after insert or delete on public.meal_votes
  for each row execute function private.touch_meal_week();

create trigger meal_week_options_touch_week
  after insert or update or delete on public.meal_week_options
  for each row execute function private.touch_meal_week();

-- Only meal_weeks needs to be published now
alter publication supabase_realtime drop table public.meal_votes, public.meal_week_options;
