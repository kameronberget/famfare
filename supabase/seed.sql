-- Local development seed. Runs after migrations on `supabase db reset`.

-- ---------------------------------------------------------------------------
-- Canonical ingredient dictionary (category drives shopping-list aisles)
-- ---------------------------------------------------------------------------

insert into public.canonical_ingredients (name, aliases, category, default_unit, default_unit_kind) values
  ('apple', '{apples}', 'Produce', 'each', 'count'),
  ('avocado', '{avocados}', 'Produce', 'each', 'count'),
  ('banana', '{bananas}', 'Produce', 'each', 'count'),
  ('bell pepper', '{bell peppers,red pepper,green pepper}', 'Produce', 'each', 'count'),
  ('broccoli', '{broccoli florets}', 'Produce', 'lb', 'mass'),
  ('carrot', '{carrots,baby carrots}', 'Produce', 'lb', 'mass'),
  ('cilantro', '{}', 'Produce', 'bunch', 'count'),
  ('garlic', '{garlic cloves,clove garlic,cloves garlic}', 'Produce', 'clove', 'count'),
  ('lemon', '{lemons}', 'Produce', 'each', 'count'),
  ('lettuce', '{romaine,iceberg lettuce}', 'Produce', 'head', 'count'),
  ('lime', '{limes}', 'Produce', 'each', 'count'),
  ('onion', '{onions,yellow onion,white onion}', 'Produce', 'each', 'count'),
  ('potato', '{potatoes,russet potatoes}', 'Produce', 'lb', 'mass'),
  ('spinach', '{baby spinach}', 'Produce', 'oz', 'mass'),
  ('strawberry', '{strawberries}', 'Produce', 'lb', 'mass'),
  ('tomato', '{tomatoes}', 'Produce', 'each', 'count'),
  ('bacon', '{}', 'Meat & Seafood', 'oz', 'mass'),
  ('chicken breast', '{chicken breasts,boneless chicken breast}', 'Meat & Seafood', 'lb', 'mass'),
  ('chicken thigh', '{chicken thighs}', 'Meat & Seafood', 'lb', 'mass'),
  ('ground beef', '{hamburger,minced beef,lean ground beef}', 'Meat & Seafood', 'lb', 'mass'),
  ('ground turkey', '{}', 'Meat & Seafood', 'lb', 'mass'),
  ('salmon', '{salmon fillet,salmon fillets}', 'Meat & Seafood', 'lb', 'mass'),
  ('sliced turkey', '{turkey slices,deli turkey}', 'Deli', 'oz', 'mass'),
  ('sliced ham', '{ham slices,deli ham}', 'Deli', 'oz', 'mass'),
  ('butter', '{unsalted butter,salted butter}', 'Dairy & Eggs', 'tbsp', 'volume'),
  ('cheddar cheese', '{shredded cheddar,cheddar}', 'Dairy & Eggs', 'oz', 'mass'),
  ('cream cheese', '{}', 'Dairy & Eggs', 'oz', 'mass'),
  ('egg', '{eggs,large eggs}', 'Dairy & Eggs', 'each', 'count'),
  ('greek yogurt', '{yogurt}', 'Dairy & Eggs', 'oz', 'mass'),
  ('milk', '{whole milk,2% milk}', 'Dairy & Eggs', 'cup', 'volume'),
  ('mozzarella cheese', '{mozzarella,shredded mozzarella}', 'Dairy & Eggs', 'oz', 'mass'),
  ('parmesan cheese', '{parmesan,grated parmesan}', 'Dairy & Eggs', 'oz', 'mass'),
  ('sour cream', '{}', 'Dairy & Eggs', 'oz', 'mass'),
  ('bagel', '{bagels}', 'Bakery', 'each', 'count'),
  ('bread', '{sandwich bread,sliced bread}', 'Bakery', 'loaf', 'count'),
  ('hamburger bun', '{hamburger buns,buns}', 'Bakery', 'each', 'count'),
  ('tortilla', '{tortillas,flour tortillas,corn tortillas}', 'Bakery', 'each', 'count'),
  ('black beans', '{}', 'Canned & Jarred', 'can', 'count'),
  ('chicken broth', '{chicken stock}', 'Canned & Jarred', 'cup', 'volume'),
  ('diced tomatoes', '{canned tomatoes}', 'Canned & Jarred', 'can', 'count'),
  ('marinara sauce', '{pasta sauce,marinara,spaghetti sauce}', 'Canned & Jarred', 'oz', 'mass'),
  ('peanut butter', '{}', 'Canned & Jarred', 'tbsp', 'volume'),
  ('salsa', '{}', 'Canned & Jarred', 'oz', 'mass'),
  ('tomato paste', '{}', 'Canned & Jarred', 'tbsp', 'volume'),
  ('jam', '{jelly,strawberry jam}', 'Canned & Jarred', 'tbsp', 'volume'),
  ('pasta', '{ziti,penne,spaghetti,macaroni}', 'Pasta, Rice & Grains', 'oz', 'mass'),
  ('rice', '{white rice,brown rice}', 'Pasta, Rice & Grains', 'cup', 'volume'),
  ('rolled oats', '{oats,oatmeal}', 'Pasta, Rice & Grains', 'cup', 'volume'),
  ('cereal', '{}', 'Breakfast', 'oz', 'mass'),
  ('maple syrup', '{syrup,pancake syrup}', 'Breakfast', 'tbsp', 'volume'),
  ('pancake mix', '{}', 'Breakfast', 'cup', 'volume'),
  ('all-purpose flour', '{flour}', 'Baking', 'cup', 'volume'),
  ('baking powder', '{}', 'Baking', 'tsp', 'volume'),
  ('brown sugar', '{}', 'Baking', 'cup', 'volume'),
  ('sugar', '{granulated sugar,white sugar}', 'Baking', 'cup', 'volume'),
  ('vanilla extract', '{vanilla}', 'Baking', 'tsp', 'volume'),
  ('black pepper', '{pepper}', 'Spices', 'tsp', 'volume'),
  ('chili powder', '{}', 'Spices', 'tsp', 'volume'),
  ('cumin', '{ground cumin}', 'Spices', 'tsp', 'volume'),
  ('garlic powder', '{}', 'Spices', 'tsp', 'volume'),
  ('italian seasoning', '{}', 'Spices', 'tsp', 'volume'),
  ('paprika', '{}', 'Spices', 'tsp', 'volume'),
  ('salt', '{kosher salt,sea salt}', 'Spices', 'tsp', 'volume'),
  ('taco seasoning', '{taco seasoning mix}', 'Spices', 'tbsp', 'volume'),
  ('honey', '{}', 'Condiments', 'tbsp', 'volume'),
  ('ketchup', '{}', 'Condiments', 'tbsp', 'volume'),
  ('mayonnaise', '{mayo}', 'Condiments', 'tbsp', 'volume'),
  ('mustard', '{yellow mustard,dijon mustard}', 'Condiments', 'tbsp', 'volume'),
  ('olive oil', '{extra virgin olive oil}', 'Condiments', 'tbsp', 'volume'),
  ('ranch dressing', '{ranch}', 'Condiments', 'tbsp', 'volume'),
  ('soy sauce', '{}', 'Condiments', 'tbsp', 'volume'),
  ('vegetable oil', '{canola oil,cooking oil}', 'Condiments', 'tbsp', 'volume'),
  ('frozen peas', '{peas}', 'Frozen', 'oz', 'mass'),
  ('frozen waffles', '{waffles}', 'Frozen', 'each', 'count'),
  ('ice cream', '{}', 'Frozen', 'pint', 'volume'),
  ('crackers', '{}', 'Snacks', 'oz', 'mass'),
  ('granola bar', '{granola bars}', 'Snacks', 'each', 'count'),
  ('apple juice', '{}', 'Beverages', 'oz', 'volume'),
  ('coffee', '{ground coffee}', 'Beverages', 'oz', 'mass');

-- ---------------------------------------------------------------------------
-- Demo family: sign in as dev@famfare.local / famfare-dev
-- Kids: Maya (PIN 1234) and Leo (no PIN). This week is planned; next week's
-- ballot is open for voting. Pantry memory has a few staples and always-haves.
-- ---------------------------------------------------------------------------

do $$
declare
  v_user uuid := '00000000-0000-4000-8000-000000000001';
  v_family uuid := '00000000-0000-4000-8000-0000000000f1';
  v_parent uuid := '00000000-0000-4000-8000-0000000000b1';
  v_kid1 uuid := '00000000-0000-4000-8000-0000000000a1';
  v_kid2 uuid := '00000000-0000-4000-8000-0000000000a2';
  v_week uuid := gen_random_uuid();
  v_this_week uuid := gen_random_uuid();
  -- Next week's start (family weeks start on Sunday)
  v_week_start date := current_date + (7 - extract(dow from current_date)::int);
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated',
    'dev@famfare.local', extensions.crypt('famfare-dev', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"display_name":"Dev Parent"}', now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), v_user, v_user::text,
    jsonb_build_object('sub', v_user::text, 'email', 'dev@famfare.local', 'email_verified', true),
    'email', now(), now(), now()
  );

  insert into public.families (id, name, owner_user_id) values (v_family, 'The Dev Family', v_user);
  insert into public.subscriptions (family_id, plan, monthly_grocer_run_limit)
  values (v_family, 'founding_free_for_life', 4);

  insert into public.family_members (id, family_id, user_id, role, display_name, avatar_url, pin_hash) values
    (v_parent, v_family, v_user, 'parent', 'Dev Parent', 'emoji:avocado', null),
    (v_kid1, v_family, null, 'child', 'Maya', 'emoji:strawberry', extensions.crypt('1234', extensions.gen_salt('bf'))),
    (v_kid2, v_family, null, 'child', 'Leo', 'emoji:lemon', null);

  -- Recipes: (title, slots, servings, prep, cook, tags, steps)
  create temp table seed_recipes (key text primary key, id uuid default gen_random_uuid()) on commit drop;
  insert into seed_recipes (key) values
    ('tacos'), ('ziti'), ('chicken'), ('salmon'), ('pancakes'), ('oats'), ('waffles'), ('wraps'), ('pbj');

  insert into public.recipes
    (id, family_id, title, meal_slots, servings, prep_minutes, cook_minutes, tags, instructions, created_by_member_id)
  select r.id, v_family, d.title, d.slots, d.servings, d.prep, d.cook, d.tags,
         (select jsonb_agg(jsonb_build_object('step', i, 'text', s)) from unnest(d.steps) with ordinality as t(s, i)),
         v_parent
  from (values
    ('tacos', 'Taco night', '{dinner}'::text[], 4, 10, 15, '{kid-favorite,quick}'::text[],
      array['Brown the beef with taco seasoning.', 'Warm the tortillas.', 'Set out toppings and build tacos.']),
    ('ziti', 'Baked ziti', '{dinner}', 6, 15, 30, '{kid-favorite}',
      array['Boil pasta until just shy of done.', 'Mix with marinara and half the cheese.', 'Top with the rest of the cheese and bake at 375°F for 20 minutes.']),
    ('chicken', 'Sheet-pan chicken and potatoes', '{dinner}', 4, 15, 35, '{}',
      array['Toss chicken and potatoes with oil and paprika.', 'Roast at 425°F for 35 minutes.']),
    ('salmon', 'Honey-garlic salmon', '{dinner}', 4, 10, 15, '{quick}',
      array['Whisk honey, soy sauce and garlic.', 'Brush on salmon and bake at 400°F for 12–15 minutes.']),
    ('pancakes', 'Saturday pancakes', '{breakfast}', 4, 5, 15, '{kid-favorite}',
      array['Whisk pancake mix, milk and eggs.', 'Cook on a buttered griddle.', 'Serve with strawberries and syrup.']),
    ('oats', 'Overnight oats', '{breakfast}', 4, 10, 0, '{quick}',
      array['Mix oats, milk and yogurt.', 'Refrigerate overnight.', 'Top with banana and honey.']),
    ('waffles', 'Toaster waffles and fruit', '{breakfast}', 4, 2, 5, '{quick,kid-favorite}',
      array['Toast the waffles.', 'Serve with sliced strawberries.']),
    ('wraps', 'Turkey wraps', '{lunch}', 4, 10, 0, '{quick}',
      array['Spread cream cheese on tortillas.', 'Layer turkey and spinach.', 'Roll up and slice.']),
    ('pbj', 'PB&J and apple slices', '{lunch,snack}', 4, 5, 0, '{quick,kid-favorite}',
      array['Make sandwiches.', 'Slice apples.'])
  ) as d(key, title, slots, servings, prep, cook, tags, steps)
  join seed_recipes r on r.key = d.key;

  -- Ingredients: base quantities are grams (mass), ml (volume) or the count itself
  insert into public.recipe_ingredients
    (family_id, recipe_id, canonical_ingredient_id, raw_text, quantity, unit, unit_kind, quantity_base, sort_order)
  select v_family, r.id, c.id, i.raw_text, i.qty, i.unit, i.kind,
         round(i.qty * case i.unit
           when 'lb' then 453.592 when 'oz' then 28.3495
           when 'cup' then 236.588 when 'tbsp' then 14.787 when 'tsp' then 4.929
           else 1 end, 3),
         i.sort_order
  from (values
    ('tacos', 0, '1 lb ground beef', 1, 'lb', 'mass', 'ground beef'),
    ('tacos', 1, '2 tbsp taco seasoning', 2, 'tbsp', 'volume', 'taco seasoning'),
    ('tacos', 2, '8 tortillas', 8, null, 'count', 'tortilla'),
    ('tacos', 3, '4 oz shredded cheddar', 4, 'oz', 'mass', 'cheddar cheese'),
    ('tacos', 4, '8 oz salsa', 8, 'oz', 'mass', 'salsa'),
    ('ziti', 0, '16 oz ziti', 16, 'oz', 'mass', 'pasta'),
    ('ziti', 1, '24 oz marinara sauce', 24, 'oz', 'mass', 'marinara sauce'),
    ('ziti', 2, '8 oz shredded mozzarella', 8, 'oz', 'mass', 'mozzarella cheese'),
    ('ziti', 3, '2 oz grated parmesan', 2, 'oz', 'mass', 'parmesan cheese'),
    ('chicken', 0, '2 lb chicken thighs', 2, 'lb', 'mass', 'chicken thigh'),
    ('chicken', 1, '1.5 lb potatoes', 1.5, 'lb', 'mass', 'potato'),
    ('chicken', 2, '2 tbsp olive oil', 2, 'tbsp', 'volume', 'olive oil'),
    ('chicken', 3, '1 tsp paprika', 1, 'tsp', 'volume', 'paprika'),
    ('salmon', 0, '1.5 lb salmon fillets', 1.5, 'lb', 'mass', 'salmon'),
    ('salmon', 1, '3 tbsp honey', 3, 'tbsp', 'volume', 'honey'),
    ('salmon', 2, '2 tbsp soy sauce', 2, 'tbsp', 'volume', 'soy sauce'),
    ('salmon', 3, '3 cloves garlic', 3, null, 'count', 'garlic'),
    ('pancakes', 0, '2 cups pancake mix', 2, 'cup', 'volume', 'pancake mix'),
    ('pancakes', 1, '1 cup milk', 1, 'cup', 'volume', 'milk'),
    ('pancakes', 2, '2 eggs', 2, null, 'count', 'egg'),
    ('pancakes', 3, '1 lb strawberries', 1, 'lb', 'mass', 'strawberry'),
    ('pancakes', 4, '4 tbsp maple syrup', 4, 'tbsp', 'volume', 'maple syrup'),
    ('oats', 0, '2 cups rolled oats', 2, 'cup', 'volume', 'rolled oats'),
    ('oats', 1, '2 cups milk', 2, 'cup', 'volume', 'milk'),
    ('oats', 2, '8 oz greek yogurt', 8, 'oz', 'mass', 'greek yogurt'),
    ('oats', 3, '2 bananas', 2, null, 'count', 'banana'),
    ('waffles', 0, '8 frozen waffles', 8, null, 'count', 'frozen waffles'),
    ('waffles', 1, '0.5 lb strawberries', 0.5, 'lb', 'mass', 'strawberry'),
    ('wraps', 0, '4 tortillas', 4, null, 'count', 'tortilla'),
    ('wraps', 1, '8 oz sliced turkey', 8, 'oz', 'mass', 'sliced turkey'),
    ('wraps', 2, '4 oz cream cheese', 4, 'oz', 'mass', 'cream cheese'),
    ('wraps', 3, '2 oz baby spinach', 2, 'oz', 'mass', 'spinach'),
    ('pbj', 0, '8 slices bread', 8, 'slice', 'count', 'bread'),
    ('pbj', 1, '8 tbsp peanut butter', 8, 'tbsp', 'volume', 'peanut butter'),
    ('pbj', 2, '4 tbsp jam', 4, 'tbsp', 'volume', 'jam'),
    ('pbj', 3, '2 apples', 2, null, 'count', 'apple')
  ) as i(recipe_key, sort_order, raw_text, qty, unit, kind, canonical_name)
  join seed_recipes r on r.key = i.recipe_key
  join public.canonical_ingredients c on c.name = i.canonical_name;

  -- Next week's ballot, open for voting
  insert into public.meal_weeks (id, family_id, week_start, status, voting_opens_at)
  values (v_week, v_family, v_week_start, 'voting', now());

  insert into public.meal_week_options (family_id, meal_week_id, recipe_id, meal_slot, added_by_member_id)
  select v_family, v_week, r.id, o.slot, v_parent
  from (values
    ('tacos', 'dinner'), ('ziti', 'dinner'), ('chicken', 'dinner'), ('salmon', 'dinner'),
    ('pancakes', 'breakfast'), ('oats', 'breakfast'), ('waffles', 'breakfast'),
    ('wraps', 'lunch'), ('pbj', 'lunch')
  ) as o(key, slot)
  join seed_recipes r on r.key = o.key;

  -- This week: already planned (so the shopping list can be built right away)
  insert into public.meal_weeks (id, family_id, week_start, status, finalized_at, finalized_by_member_id)
  values (v_this_week, v_family, v_week_start - 7, 'planned', now(), v_parent);

  insert into public.meal_plan_entries (family_id, meal_week_id, plan_date, meal_slot, recipe_id, custom_label, chosen_by_member_id)
  select v_family, v_this_week, v_week_start - 7 + p.day_offset, p.slot, r.id, p.label, v_parent
  from (values
    (0, 'dinner', 'tacos', null), (1, 'dinner', 'ziti', null), (2, 'dinner', 'chicken', null),
    (3, 'dinner', null, 'Leftovers'), (4, 'dinner', 'salmon', null), (5, 'dinner', 'tacos', null),
    (6, 'breakfast', 'pancakes', null), (0, 'breakfast', 'oats', null),
    (0, 'lunch', 'wraps', null), (1, 'lunch', 'pbj', null)
  ) as p(day_offset, slot, key, label)
  left join seed_recipes r on r.key = p.key;

  insert into public.pantry_items (family_id, kind, canonical_ingredient_id, display_name, category, quantity, unit, created_by_member_id)
  select v_family, p.kind, c.id, c.name, c.category, p.qty, p.unit, v_parent
  from (values
    ('staple', 'milk', 1, 'gallon'), ('staple', 'egg', 12, null), ('staple', 'banana', 6, null),
    ('always_have', 'salt', null, null), ('always_have', 'olive oil', null, null),
    ('always_have', 'black pepper', null, null), ('always_have', 'soy sauce', null, null)
  ) as p(kind, name, qty, unit)
  join public.canonical_ingredients c on c.name = p.name;

  -- Our Stuff: the furnace filter is due this week
  insert into public.household_items
    (family_id, name, brand, size, specs_note, category, where_to_buy, reorder_cadence_days, last_purchased_at, created_by_member_id)
  values
    ('00000000-0000-4000-8000-0000000000f1', 'Family shampoo', 'Suave', '28 oz', 'Daily clarifying', 'Shampoo', 'Target', 30, now() - interval '10 days', '00000000-0000-4000-8000-0000000000b1'),
    ('00000000-0000-4000-8000-0000000000f1', 'Motor oil 5W-30', 'Mobil 1', '5 qt', 'Full synthetic', 'Auto', 'Walmart', 180, now() - interval '20 days', '00000000-0000-4000-8000-0000000000b1'),
    ('00000000-0000-4000-8000-0000000000f1', 'Furnace filter', 'Filtrete', '16×25×1', 'Pleated', 'HVAC', 'Target', 90, now() - interval '86 days', '00000000-0000-4000-8000-0000000000b1'),
    ('00000000-0000-4000-8000-0000000000f1', 'Leo''s hair gel', 'Got2b', '6 oz', 'The purple one', 'Hair care', 'Target', 30, now() - interval '15 days', '00000000-0000-4000-8000-0000000000b1');

  -- Maya has already voted
  insert into public.meal_votes (family_id, meal_week_id, recipe_id, member_id, meal_slot)
  select v_family, v_week, r.id, v_kid1, o.slot
  from (values ('tacos', 'dinner'), ('ziti', 'dinner'), ('pancakes', 'breakfast'), ('pbj', 'lunch')) as o(key, slot)
  join seed_recipes r on r.key = o.key;
end;
$$;
