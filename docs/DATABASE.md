# Famfare Database Schema Blueprint

A Postgres/Supabase data model for the Famfare family lifestyle app, starting with the Phase 1 meal-planning must-haves and adding the family hub and monetization tables without reworking earlier ones.

The family is the tenant. Every MVP screen (family setup, recipe library, weekly vote, shopping list, grocer checkout) maps to a small set of tables below, and each later phase adds tables beside them rather than changing them. The schema has 25 tables: 15 in Phase 1, 5 in Phase 2, and 5 in Phase 3.

Type names such as `member_role` or `order_run_status` in the table listings stand for `text` columns with CHECK constraints. For Phase 1 tables, the nullability, defaults, constraints, and indexes below are taken from the starter SQL in this document. Phase 2 and 3 tables do not have DDL yet, so their listings show the designed columns and notes only.

## Contents

1. [Architecture & Anti-Tech-Debt Principles](#architecture--anti-tech-debt-principles)
2. [Data Relationship Overview](#data-relationship-overview)
3. [Schema Reference](#schema-reference)
4. [Security & Supabase RLS Matrix](#security--supabase-rls-matrix)
5. [Starter SQL (Phase 1)](#starter-sql-phase-1)
6. [Open Decisions](#open-decisions)

## Architecture & Anti-Tech-Debt Principles

- **Strict family_id multi-tenancy** (Isolation): Every tenant table carries family_id NOT NULL, with (family_id, …) indexes. Composite foreign keys such as (recipe_id, family_id) make it impossible to link one family's row to another family's data, and each RLS policy comes down to one membership check.
- **UUID keys, timestamptz, soft deletes** (History): UUID primary keys everywhere and timestamptz for every timestamp. archived_at on recipes, members, lists, and household items means past meal plans, votes, and order runs still resolve recipes a family has retired.
- **Normalized ingredients plus raw AI output** (Aggregation): recipe_ingredients links to a global canonical_ingredients dictionary and stores base-unit quantities, so shopping-list aggregation (“1 lb + 0.5 lb ground beef”) works from day one. raw_extract_json keeps the untouched AI output, so better parsing can re-normalize later without re-scraping.
- **COPPA by design** (Kids): Child family_members rows need no email or auth account; parents manage them through PIN or device sessions. Deal and affiliate tables require a parent member and reject child ids.
- **Cost-control caching in the schema** (Cost): store_product_cache remembers each family's product URL and SKU per store, for fast, cheap Browserbase + Stagehand runs. upc_catalog_cache is a global barcode cache, so UPCitemdb is never called twice for the same UPC. grocery_order_runs records browser minutes, tokens, and estimated cost per run.
- **No raw credentials** (Security): Grocery store passwords are never stored. grocer_connections and calendar_sources hold only Vault secret references to Browserbase Context IDs, OAuth tokens, and private ICS URLs. Invite and share tokens are stored hashed.
- **Checked text instead of enums** (Evolution): Status and role columns are text with CHECK constraints (shown under type names like member_role in the explorer). Adding a status later is a one-line constraint change instead of an enum migration.
- **Later phases add tables, never reshape them** (Zero rework): Phase 2 and 3 tables only reference Phase 1 tables. Columns anticipated early, such as families.intake_email_slug, store_product_cache.upc, and meal_votes.rank, are nullable and unused until needed.

## Data Relationship Overview

Solid lines are Phase 1 relationships; dashed lines are Phase 2 and 3 additions that only point back at Phase 1 tables. The entity-relationship view below shows table-level foreign keys.

```mermaid
flowchart LR
  families(["families<br/>Tenant root"])
  subgraph P1["Phase 1: MVP Must-Haves"]
    direction TB
    identity["Identity & Billing<br/>family_members, family_invites, subscriptions"]
    recipes["Meal Library<br/>recipes, recipe_ingredients"]
    voting["Voting & Meal Plan<br/>meal_weeks, meal_votes, meal_plan_entries"]
    lists["Shopping Lists<br/>shopping_lists, shopping_list_items"]
    runs["Grocery Automation<br/>grocer_connections, grocery_order_runs"]
    products["store_product_cache<br/>Per-family product URLs/SKUs"]
  end
  canonical[("canonical_ingredients<br/>Global dictionary")]
  subgraph P2["Phase 2: Family Hub"]
    direction TB
    calendar["Calendar & Sports<br/>calendar_sources, calendar_events, calendar_share_links"]
    stuff["Our Stuff<br/>household_items"]
  end
  upc[("upc_catalog_cache<br/>Global barcode cache")]
  subgraph P3["Phase 3: Extended Circle"]
    direction TB
    intake["ai_intake_messages<br/>Coach emails & screenshots"]
    wish["Wish Lists<br/>wish_lists, wish_list_items"]
    deals["Parent-Only Deals<br/>parent_deal_preferences, affiliate_events"]
  end
  families -- has --> identity
  families -- owns --> recipes
  families --> voting
  recipes -- "normalized to" --> canonical
  recipes -- "voted on" --> voting
  voting -- generates --> lists
  lists -- "ordered by" --> runs
  lists -- "matched to" --> products
  runs -- "reads/writes" --> products
  families -.-> calendar
  families -.-> stuff
  intake -. "parsed into" .-> calendar
  stuff -. "looks up" .-> upc
  stuff -.-> products
  identity -. "owned by member" .-> wish
  identity -. "parents only" .-> deals
```

### Entity relationships (foreign keys)

```mermaid
erDiagram
  auth_users ||--o{ families : "creates"
  families ||--o{ family_members : "has"
  families ||--o{ family_invites : "issues"
  families ||--|| subscriptions : "has one"
  families ||--o{ recipes : "owns"
  recipes ||--o{ recipe_ingredients : "contains"
  canonical_ingredients ||--o{ recipe_ingredients : "normalizes"
  families ||--o{ meal_weeks : "plans"
  meal_weeks ||--o{ meal_votes : "collects"
  recipes ||--o{ meal_votes : "receives"
  family_members ||--o{ meal_votes : "casts"
  meal_weeks ||--o{ meal_plan_entries : "decides"
  recipes ||--o{ meal_plan_entries : "fills"
  families ||--o{ shopping_lists : "owns"
  meal_weeks ||--o{ shopping_lists : "generates"
  shopping_lists ||--o{ shopping_list_items : "contains"
  families ||--o{ grocer_connections : "connects"
  families ||--o{ store_product_cache : "remembers"
  store_product_cache ||--o{ shopping_list_items : "preferred for"
  shopping_lists ||--o{ grocery_order_runs : "ordered by"
  grocer_connections ||--o{ grocery_order_runs : "used by"
  families ||--o{ calendar_sources : "P2 syncs"
  calendar_sources ||--o{ calendar_events : "P2 feeds"
  families ||--o{ calendar_share_links : "P2 shares"
  upc_catalog_cache ||--o{ household_items : "P2 describes"
  store_product_cache ||--o{ household_items : "P2 reorders via"
  families ||--o{ household_items : "P2 owns"
  families ||--o{ ai_intake_messages : "P3 receives"
  family_members ||--o{ wish_lists : "P3 owns"
  wish_lists ||--o{ wish_list_items : "P3 contains"
  family_members ||--o{ parent_deal_preferences : "P3 parent opts in"
  family_members ||--o{ affiliate_events : "P3 parent attributed"
  grocery_order_runs ||--o{ affiliate_events : "P3 attributed to"
```

Relationships are one-to-many from the left table, except `subscriptions`, which is one per family. `auth_users` stands for Supabase `auth.users`.

## Schema Reference

### Phase 1: MVP Must-Haves

Everything the meal-planning MVP needs: family accounts and invites, the recipe library with normalized ingredients, weekly voting, shopping lists, and grocery automation. 16 tables.

#### Identity, Access & Billing

##### `families`

The tenant root. Every tenant-owned row points here through family_id.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` | default gen_random_uuid() |
| `name` | `text` | NOT NULL |  |  | Display name, e.g. “The Olson Family” |
| `owner_user_id` | `uuid` | NOT NULL |  | `REFERENCES auth.users(id)` | Parent who created the family |
| `timezone` | `text` | NOT NULL | `'America/Chicago'` |  | IANA zone; drives week boundaries and vote close |
| `week_starts_on` | `smallint` | NOT NULL | `0` | `CHECK (week_starts_on between 0 and 6)` | 0 = Sunday … 6 = Saturday; default 0 |
| `intake_email_slug` | `text` | NULL |  | `UNIQUE` | Local part of the Phase 3 forwarding address; reserved now, nullable |
| `settings` | `jsonb` | NOT NULL | `'{}'::jsonb` |  | UI preferences only; never relational data |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  | default now() |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  | default now() |
| `archived_at` | `timestamptz` | NULL |  |  | Soft delete |

##### `family_members`

One row per person in a family. Children and parent-managed guests need no auth account or email.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` | Stable person id used by votes, events, wish lists |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `user_id` | `uuid` | NULL |  | `REFERENCES auth.users(id) on delete set null` | NULL for children and parent-managed guests |
| `role` | `text` | NOT NULL |  | `CHECK (role in ('parent','child','guest'))` | parent \| child \| guest |
| `display_name` | `text` | NOT NULL |  |  | Shown on votes and avatars |
| `avatar_url` | `text` | NULL |  |  | Optional |
| `color` | `text` | NULL |  |  | Calendar and avatar color per person |
| `birth_year` | `smallint` | NULL |  |  | Optional; supports age-aware features without a full birth date |
| `pin_hash` | `text` | NULL |  |  | Optional hash of a parent-set child PIN; never the PIN itself |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `archived_at` | `timestamptz` | NULL |  |  | A member leaves, but their votes and history stay intact |

Table constraints:

- `unique (id, family_id)`

Indexes:

- `UNIQUE INDEX family_members_user_family_uq on family_members (user_id, family_id) where user_id is not null`
- `INDEX family_members_family_idx on family_members (family_id) where archived_at is null`
- `INDEX family_members_user_idx on family_members (user_id) where user_id is not null`

- UNIQUE (user_id, family_id) where user_id is not null.
- UNIQUE (id, family_id) lets child tables use composite foreign keys that prove a member belongs to the same family.
- Child device sessions are created server-side by a parent and carry the member id in the JWT app_metadata.

##### `family_invites`

One table for joining a family and for Founding Family golden codes.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NULL |  | `REFERENCES families(id) on delete cascade` | NULL only for founding_family codes that create a new family |
| `kind` | `text` | NOT NULL | `'family_join'` | `CHECK (kind in ('family_join','founding_family'))` | family_join \| founding_family |
| `code_hash` | `text` | NOT NULL |  | `UNIQUE` | SHA-256 of the invite code; the raw code only ever lives in the link |
| `invited_email` | `text` | NULL |  |  | Optional, for email invites |
| `role` | `text` | NOT NULL | `'child'` | `CHECK (role in ('parent','child','guest'))` | Role granted on acceptance |
| `created_by_member_id` | `uuid` | NULL |  |  | NULL for codes issued by the app owner |
| `grants_plan` | `text` | NULL |  | `CHECK (grants_plan in ('free','pro','founding_free_for_life'))` | founding_free_for_life for golden codes |
| `max_uses` | `int` | NOT NULL | `1` |  | Golden codes can be single-use or shared |
| `use_count` | `int` | NOT NULL | `0` |  | Golden codes can be single-use or shared |
| `expires_at` | `timestamptz` | NULL |  |  | Lifecycle |
| `accepted_at` | `timestamptz` | NULL |  |  | Lifecycle |
| `revoked_at` | `timestamptz` | NULL |  |  | Lifecycle |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Table constraints:

- `check (kind = 'founding_family' or family_id is not null)`
- `foreign key (created_by_member_id, family_id) references family_members (id, family_id)`

Indexes:

- `INDEX family_invites_family_idx on family_invites (family_id)`

##### `subscriptions`

One row per family: plan, grocer-run caps, and Stripe references.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `UNIQUE`; `REFERENCES families(id) on delete cascade` | One subscription per family |
| `plan` | `text` | NOT NULL | `'free'` | `CHECK (plan in ('free','pro','founding_free_for_life'))` | free \| pro \| founding_free_for_life |
| `status` | `text` | NOT NULL | `'active'` | `CHECK (status in ('active','trialing','past_due','canceled'))` | active \| trialing \| past_due \| canceled |
| `billing_interval` | `text` | NULL |  | `CHECK (billing_interval in ('month','year'))` | month \| year; NULL for free and founding |
| `monthly_grocer_run_limit` | `int` | NOT NULL | `0` |  | Browserbase run cap, e.g. 4 for founding families |
| `grocer_runs_used_this_period` | `int` | NOT NULL | `0` |  | Incremented by the worker per run |
| `period_started_at` | `timestamptz` | NOT NULL | `now()` |  | Usage window reset |
| `stripe_customer_id` | `text` | NULL |  | `UNIQUE` | Stripe references only; no card data |
| `stripe_subscription_id` | `text` | NULL |  | `UNIQUE` | Stripe references only; no card data |
| `current_period_end` | `timestamptz` | NULL |  |  |  |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |

- Written only by the Stripe webhook through the service role; parents can read.

#### Meal Library & AI Normalization

##### `recipes`

A family's meal library and the source for votes, plans, and shopping lists.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `title` | `text` | NOT NULL |  |  |  |
| `description` | `text` | NULL |  |  |  |
| `servings` | `numeric(6,2)` | NULL |  |  | Scaling base for shopping lists |
| `prep_minutes` | `int` | NULL |  |  |  |
| `cook_minutes` | `int` | NULL |  |  |  |
| `instructions` | `jsonb` | NOT NULL | `'[]'::jsonb` |  | Ordered steps: [{ step, text }] |
| `meal_slots` | `text[]` | NOT NULL | `'{}'` |  | Slots this meal suits: breakfast, lunch, dinner, snack |
| `tags` | `text[]` | NOT NULL | `'{}'` |  | e.g. kid-favorite, quick, vegetarian |
| `image_url` | `text` | NULL |  |  | Storage path or source image |
| `source_type` | `text` | NOT NULL | `'manual'` | `CHECK (source_type in ('manual','url','photo','import'))` | manual \| url \| photo \| import |
| `source_url` | `text` | NULL |  |  | Original site or cookbook |
| `source_name` | `text` | NULL |  |  | Original site or cookbook |
| `raw_extract_json` | `jsonb` | NULL |  |  | Untouched AI extraction output plus model and prompt version |
| `extraction_status` | `text` | NOT NULL | `'done'` | `CHECK (extraction_status in ('pending','done','needs_review','failed'))` | pending \| done \| needs_review \| failed |
| `created_by_member_id` | `uuid` | NULL |  |  |  |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `archived_at` | `timestamptz` | NULL |  |  | Archived recipes stay on past plans |

Table constraints:

- `unique (id, family_id)`
- `foreign key (created_by_member_id, family_id) references family_members (id, family_id)`

Indexes:

- `INDEX recipes_family_active_idx on recipes (family_id) where archived_at is null`

- UNIQUE (id, family_id) for composite foreign keys from votes, plan entries, and list items.

##### `canonical_ingredients`

Global ingredient dictionary shared by all families, so “1 lb” and “0.5 lb” of ground beef merge into one list line.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `name` | `text` | NOT NULL |  | `UNIQUE` | Normalized singular name, e.g. “ground beef” |
| `aliases` | `text[]` | NOT NULL | `'{}'` |  | “hamburger”, “minced beef” |
| `category` | `text` | NULL |  |  | Store aisle: produce, meat, dairy, pantry… |
| `default_unit` | `text` | NULL |  |  | Preferred shopping unit |
| `default_unit_kind` | `text` | NULL |  | `CHECK (default_unit_kind in ('count','mass','volume'))` | count \| mass \| volume |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Indexes:

- `INDEX canonical_ingredients_aliases_idx on canonical_ingredients using gin (aliases)`

- Global, not tenant data: readable by signed-in members, writable only by the service role.
- No family_id, and nothing here records which family uses an ingredient.

##### `recipe_ingredients`

Structured ingredient lines per recipe, linked to the dictionary once a match is confident.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key, copied down for simple RLS |
| `recipe_id` | `uuid` | NOT NULL |  |  | Composite FK (recipe_id, family_id) |
| `canonical_ingredient_id` | `uuid` | NULL |  | `REFERENCES canonical_ingredients(id)` | NULL until matched; raw text still displays |
| `raw_text` | `text` | NOT NULL |  |  | Original line, e.g. “1½ lbs ground beef, browned” |
| `quantity` | `numeric(10,3)` | NULL |  |  | Parsed amount |
| `unit` | `text` | NULL |  |  | As written |
| `unit_kind` | `text` | NULL |  | `CHECK (unit_kind in ('count','mass','volume'))` | Aggregation only merges compatible units |
| `quantity_base` | `numeric(12,3)` | NULL |  |  | Converted to grams or ml for clean summation |
| `preparation` | `text` | NULL |  |  | “diced”, “room temperature” |
| `is_optional` | `boolean` | NOT NULL | `false` |  |  |
| `sort_order` | `int` | NOT NULL | `0` |  | Keeps recipe order |

Table constraints:

- `foreign key (recipe_id, family_id) references recipes (id, family_id) on delete cascade`

Indexes:

- `INDEX recipe_ingredients_recipe_idx on recipe_ingredients (family_id, recipe_id, sort_order)`
- `INDEX recipe_ingredients_canonical_idx on recipe_ingredients (canonical_ingredient_id)`

#### Weekly Voting & Meal Plan

##### `meal_weeks`

One row per family per week; the container for voting and the final plan.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `week_start` | `date` | NOT NULL |  |  | First day of the family week |
| `status` | `text` | NOT NULL | `'draft'` | `CHECK (status in ('draft','voting','planned','locked'))` | draft \| voting \| planned \| locked |
| `voting_opens_at` | `timestamptz` | NULL |  |  | Optional schedule |
| `voting_closes_at` | `timestamptz` | NULL |  |  | Optional schedule |
| `finalized_at` | `timestamptz` | NULL |  |  | When a parent set the plan |
| `finalized_by_member_id` | `uuid` | NULL |  |  |  |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Table constraints:

- `unique (family_id, week_start)`
- `unique (id, family_id)`
- `foreign key (finalized_by_member_id, family_id) references family_members (id, family_id)`

- UNIQUE (family_id, week_start).

##### `meal_votes`

Each member's picks for a meal slot in a week. The most votes wins.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `meal_week_id` | `uuid` | NOT NULL |  |  | Composite FK |
| `recipe_id` | `uuid` | NOT NULL |  |  | Composite FK |
| `member_id` | `uuid` | NOT NULL |  |  | Who voted |
| `meal_slot` | `text` | NOT NULL |  | `CHECK (meal_slot in ('breakfast','lunch','dinner','snack'))` | breakfast \| lunch \| dinner \| snack |
| `day_of_week` | `smallint` | NULL |  | `CHECK (day_of_week between 0 and 6)` | NULL = vote for the slot in general; set for per-day voting |
| `rank` | `smallint` | NOT NULL | `1` |  | 1 by default; allows ranked-choice later with no migration |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Table constraints:

- `foreign key (meal_week_id, family_id) references meal_weeks (id, family_id) on delete cascade`
- `foreign key (recipe_id, family_id) references recipes (id, family_id)`
- `foreign key (member_id, family_id) references family_members (id, family_id)`

Indexes:

- `INDEX meal_votes_tally_idx on meal_votes (family_id, meal_week_id, meal_slot, recipe_id)`

- UNIQUE (meal_week_id, member_id, recipe_id, meal_slot, COALESCE(day_of_week, -1)): one vote per member per recipe per slot.
- Children may add and remove only their own votes, and only while the week is in voting.

##### `meal_plan_entries`

The decided plan: which recipe fills which day and slot.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `meal_week_id` | `uuid` | NOT NULL |  |  | Composite FK |
| `plan_date` | `date` | NOT NULL |  |  | Actual calendar date |
| `meal_slot` | `text` | NOT NULL |  | `CHECK (meal_slot in ('breakfast','lunch','dinner','snack'))` |  |
| `recipe_id` | `uuid` | NULL |  |  | NULL for leftovers, eating out, or a custom label |
| `custom_label` | `text` | NULL |  |  | “Pizza night”, “Leftovers” |
| `servings` | `numeric(6,2)` | NULL |  |  | Override for scaling |
| `vote_count` | `int` | NULL |  |  | Snapshot of the winning vote total |
| `chosen_by_member_id` | `uuid` | NULL |  |  | Parent who confirmed |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Table constraints:

- `check (recipe_id is not null or custom_label is not null)`
- `foreign key (meal_week_id, family_id) references meal_weeks (id, family_id) on delete cascade`
- `foreign key (recipe_id, family_id) references recipes (id, family_id)`
- `foreign key (chosen_by_member_id, family_id) references family_members (id, family_id)`

Indexes:

- `INDEX meal_plan_entries_family_date_idx on meal_plan_entries (family_id, plan_date)`

- Parents can override the vote winner; one recipe per day and slot, with custom labels allowed alongside.

#### Shopping Lists & Grocery Automation

##### `shopping_lists`

A list generated from a week's plan, or created by hand.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `meal_week_id` | `uuid` | NULL |  |  | Source week, if generated |
| `name` | `text` | NOT NULL |  |  | “Week of Dec 27” |
| `status` | `text` | NOT NULL | `'draft'` | `CHECK (status in ('draft','active','ordered','archived'))` | draft \| active \| ordered \| archived |
| `created_by_member_id` | `uuid` | NULL |  |  |  |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `archived_at` | `timestamptz` | NULL |  |  |  |

Table constraints:

- `unique (id, family_id)`
- `foreign key (meal_week_id, family_id) references meal_weeks (id, family_id)`
- `foreign key (created_by_member_id, family_id) references family_members (id, family_id)`

Indexes:

- `INDEX shopping_lists_family_idx on shopping_lists (family_id, created_at desc)`

##### `shopping_list_items`

Aggregated line items, with the pantry toggle and links back to recipes and cached store products.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `shopping_list_id` | `uuid` | NOT NULL |  |  | Composite FK |
| `canonical_ingredient_id` | `uuid` | NULL |  | `REFERENCES canonical_ingredients(id)` | Aggregation key |
| `display_name` | `text` | NOT NULL |  |  | What the parent sees |
| `quantity` | `numeric(10,3)` | NULL |  |  | Summed where units are compatible |
| `unit` | `text` | NULL |  |  | Summed where units are compatible |
| `category` | `text` | NULL |  |  | Aisle grouping |
| `already_have` | `boolean` | NOT NULL | `false` |  | Pantry toggle: stays visible but is skipped when ordering |
| `is_checked` | `boolean` | NOT NULL | `false` |  | In-store check-off |
| `source_recipe_ids` | `uuid[]` | NOT NULL | `'{}'` |  | Which meals need it |
| `preferred_store_product_cache_id` | `uuid` | NULL |  |  | Chosen product at the chosen store |
| `added_by_member_id` | `uuid` | NULL |  |  | Manual additions |
| `notes` | `text` | NULL |  |  | “organic”, “the big bag” |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Table constraints:

- `foreign key (shopping_list_id, family_id) references shopping_lists (id, family_id) on delete cascade`
- `foreign key (preferred_store_product_cache_id, family_id) references store_product_cache (id, family_id)`
- `foreign key (added_by_member_id, family_id) references family_members (id, family_id)`

Indexes:

- `INDEX shopping_list_items_list_idx on shopping_list_items (family_id, shopping_list_id, category)`

##### `grocer_connections`

A family's link to a grocer or retailer. Never stores store passwords.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `provider` | `text` | NOT NULL |  | `CHECK (provider in ('instacart','cub_foods','target','coborns','walmart','kroger'))` | instacart \| cub_foods \| target \| coborns \| walmart \| kroger |
| `connection_method` | `text` | NOT NULL |  | `CHECK (connection_method in ('api','affiliate_link','browser_agent'))` | api \| affiliate_link \| browser_agent |
| `browserbase_context_ref` | `text` | NULL |  |  | Vault secret id pointing to the Browserbase Context ID |
| `oauth_token_ref` | `text` | NULL |  |  | Vault secret id for API OAuth tokens |
| `store_location_id` | `text` | NULL |  |  | Preferred store or branch |
| `status` | `text` | NOT NULL | `'connected'` | `CHECK (status in ('connected','needs_reauth','disconnected'))` | connected \| needs_reauth \| disconnected |
| `connected_by_member_id` | `uuid` | NULL |  |  | Must be a parent |
| `last_used_at` | `timestamptz` | NULL |  |  |  |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Table constraints:

- `unique (id, family_id)`
- `unique (family_id, provider)`
- `foreign key (connected_by_member_id, family_id) references family_members (id, family_id)`

- UNIQUE (family_id, provider). Parent-only access; secret references are resolved only by the worker.

##### `store_product_cache`

Remembered product match per store and ingredient, so the agent goes straight to the product page instead of searching.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Per-family preference for brand and size |
| `provider` | `text` | NOT NULL |  | `CHECK (provider in ('instacart','cub_foods','target','coborns','walmart','kroger'))` | Which store |
| `canonical_ingredient_id` | `uuid` | NULL |  | `REFERENCES canonical_ingredients(id)` | Match key for ingredients |
| `upc` | `text` | NULL |  |  | Match key for Phase 2 household items |
| `product_name` | `text` | NOT NULL |  |  |  |
| `product_url` | `text` | NULL |  |  | Direct product page URL |
| `sku` | `text` | NULL |  |  | Store product id |
| `package_size` | `text` | NULL |  |  |  |
| `last_price_cents` | `int` | NULL |  |  |  |
| `match_confidence` | `numeric(4,3)` | NULL |  |  | 0–1; low confidence asks the parent |
| `last_verified_at` | `timestamptz` | NULL |  |  | Re-check stale URLs |
| `created_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `updated_at` | `timestamptz` | NOT NULL | `now()` |  |  |

Table constraints:

- `unique (id, family_id)`
- `check (canonical_ingredient_id is not null or upc is not null)`

- UNIQUE (family_id, provider, canonical_ingredient_id) where the ingredient is set; same for (family_id, provider, upc).

##### `grocery_order_runs`

One attempt to turn a shopping list into a cart or order, with its cost telemetry.

| Column | Type | Null | Default | Constraints | Notes |
| --- | --- | --- | --- | --- | --- |
| `id` | `uuid` | NOT NULL | `gen_random_uuid()` | `PRIMARY KEY` |  |
| `family_id` | `uuid` | NOT NULL |  | `REFERENCES families(id) on delete cascade` | Tenant key |
| `shopping_list_id` | `uuid` | NOT NULL |  |  | Composite FK |
| `grocer_connection_id` | `uuid` | NULL |  |  |  |
| `requested_by_member_id` | `uuid` | NULL |  |  | Parent who started it |
| `status` | `text` | NOT NULL | `'queued'` | `CHECK (status in ('queued','running','awaiting_parent_checkout','completed','failed'))` | queued \| running \| awaiting_parent_checkout \| completed \| failed |
| `instacart_list_url` | `text` | NULL |  |  | Affiliate-tracked shoppable list link |
| `live_view_url` | `text` | NULL |  |  | Browserbase Live View for the parent handoff |
| `browserbase_session_id` | `text` | NULL |  |  |  |
| `items_total` | `int` | NULL |  |  | Progress |
| `items_added` | `int` | NULL |  |  | Progress |
| `substitutions` | `jsonb` | NOT NULL | `'[]'::jsonb` |  | Proposed swaps awaiting parent approval |
| `browser_minutes` | `numeric(8,2)` | NULL |  |  | Cost telemetry |
| `llm_tokens_used` | `int` | NULL |  |  | Cost telemetry |
| `estimated_cost_cents` | `int` | NULL |  |  | Cost telemetry |
| `error_message` | `text` | NULL |  |  |  |
| `queued_at` | `timestamptz` | NOT NULL | `now()` |  |  |
| `started_at` | `timestamptz` | NULL |  |  |  |
| `finished_at` | `timestamptz` | NULL |  |  |  |

Table constraints:

- `foreign key (shopping_list_id, family_id) references shopping_lists (id, family_id)`
- `foreign key (grocer_connection_id, family_id) references grocer_connections (id, family_id)`
- `foreign key (requested_by_member_id, family_id) references family_members (id, family_id)`

Indexes:

- `INDEX grocery_order_runs_family_idx on grocery_order_runs (family_id, queued_at desc)`
- `INDEX grocery_order_runs_queue_idx on grocery_order_runs (status, queued_at) where status = 'queued'`

- Index (status, queued_at) lets the worker drain the Sunday queue in order.

### Phase 2: Family Hub

Calendar, sports feeds, and the “Our Stuff” drawer: 5 new tables. They only add foreign keys that point at Phase 1 tables (families, family_members, store_product_cache), so no Phase 1 table changes.

#### Unified Calendar & Sports Feeds

##### `calendar_sources`

Where events come from: Google, Outlook, or an iCal/ICS feed from a sports app.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `owner_member_id` | `uuid → family_members` | Whose account or team |
| `source_type` | `calendar_source_type` | google \| outlook \| ical \| ai_intake \| manual |
| `provider_label` | `text` | TeamReach, TeamSideline, GameChanger, TeamSnap… |
| `oauth_token_ref` | `text` | Vault secret id; never the raw token. Superseded for Google and Outlook by a `connected_account_id → connected_accounts` (built Dec 2026), which already holds the Vault-backed tokens for mail and calendar |
| `ics_url_ref` | `text` | Vault secret id for the private ICS subscription URL |
| `external_calendar_id` | `text` | Provider calendar id |
| `sync_direction` | `text` | import \| export \| both |
| `poll_interval_minutes` | `int` | Default 15–30 for ICS feeds |
| `sync_cursor` | `text` | Google syncToken or Graph deltaLink |
| `last_synced_at` | `timestamptz` | Sync health |
| `last_error` | `text` | Sync health |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |
| `archived_at` | `timestamptz` |  |

##### `calendar_events`

Normalized events from every source, tagged by person, sport, and type.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `calendar_source_id` | `uuid NULL → calendar_sources` | NULL for manual events |
| `external_uid` | `text` | UID from the feed or provider, for change detection |
| `title` | `text` |  |
| `description` | `text` |  |
| `location` | `text` |  |
| `starts_at` | `timestamptz` |  |
| `ends_at` | `timestamptz` |  |
| `all_day` | `boolean` |  |
| `member_ids` | `uuid[]` | Which family members it involves |
| `sport` | `text` |  |
| `event_type` | `text` | game \| practice \| tournament \| school \| personal \| other |
| `visibility` | `text` | family \| parents_only |
| `content_hash` | `text` | Detects a moved time or field so the app can push an alert |
| `raw_payload` | `jsonb` | Original feed data |
| `cancelled_at` | `timestamptz` | Rainouts without deleting history |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |

- UNIQUE (calendar_source_id, external_uid) makes repeated polling idempotent.

##### `calendar_share_links`

Scoped, read-only links for grandparents and extended family.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `created_by_member_id` | `uuid → family_members` | Parent |
| `label` | `text` | “Grandma's view” |
| `token_hash` | `text UNIQUE` | SHA-256 of the link token |
| `scope` | `jsonb` | { member_ids, event_types: [“game”], include_meals: false } |
| `expires_at` | `timestamptz` |  |
| `revoked_at` | `timestamptz` |  |
| `last_viewed_at` | `timestamptz` |  |
| `created_at` | `timestamptz` |  |

- Guests never query tables directly; a server endpoint validates the token and returns only the scoped events.

#### “Our Stuff” Household Drawer

##### `upc_catalog_cache`

Global barcode lookup cache shared across families, so each UPC is looked up once.

| Column | Type | Notes |
| --- | --- | --- |
| `upc` | `text PK` | Normalized GTIN-14 |
| `title` | `text` |  |
| `brand` | `text` |  |
| `category` | `text` |  |
| `image_url` | `text` |  |
| `size_or_specs` | `text` | e.g. “20x25x1”, “5W-30” |
| `source` | `text` | open_food_facts \| upcitemdb \| manual |
| `raw_lookup_json` | `jsonb` | Original API response |
| `fetched_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |

- Global like canonical_ingredients; holds product facts only, never which family scanned it.

##### `household_items`

The products a family always buys, with photo and specs.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `upc` | `text NULL → upc_catalog_cache` | Scanned barcode |
| `name` | `text` | “Furnace filter”, “Hair gel” |
| `brand` | `text` |  |
| `photo_url` | `text` | The family's own photo overrides the catalog image |
| `specs_note` | `text` | Filter size, oil weight, shade |
| `category` | `text` |  |
| `store_product_cache_id` | `uuid NULL → store_product_cache` | Known product page for reordering |
| `reorder_cadence_days` | `int` | Optional reminder interval |
| `last_purchased_at` | `timestamptz` |  |
| `created_by_member_id` | `uuid → family_members` |  |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |
| `archived_at` | `timestamptz` |  |

### Phase 3: Extended Circle & Monetization

AI intake for coach emails and screenshots, kids' wish lists, and parent-only deals and affiliate attribution: 6 new tables. Again, they only reference existing tables.

#### AI Sports Intake & Wish Lists

##### `ai_intake_messages`

Forwarded coach emails, PDFs, and screenshot drops waiting to be parsed into calendar_events.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Resolved from families.intake_email_slug |
| `submitted_by_member_id` | `uuid NULL` | Set for uploads; NULL for inbound email |
| `channel` | `text` | email \| screenshot \| pdf \| upload |
| `from_address` | `text` |  |
| `subject` | `text` |  |
| `body_text` | `text` |  |
| `attachment_urls` | `text[]` | Storage paths |
| `parse_status` | `text` | pending \| parsed \| needs_review \| failed \| ignored |
| `parsed_json` | `jsonb` | AI output with model and prompt version |
| `resulting_event_ids` | `uuid[]` | Events created or updated |
| `received_at` | `timestamptz` |  |
| `processed_at` | `timestamptz` |  |

##### `wish_lists`

A wish list owned by one family member, often a child.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `owner_member_id` | `uuid → family_members` | Composite FK |
| `title` | `text` | “Birthday”, “Christmas” |
| `occasion_date` | `date` |  |
| `share_token_hash` | `text UNIQUE` | Share link for relatives |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |
| `archived_at` | `timestamptz` |  |

##### `wish_list_items`

Items on a wish list, with spoiler-free claims by relatives.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `wish_list_id` | `uuid → wish_lists` | Composite FK |
| `title` | `text` |  |
| `url` | `text` | Product link; can carry an affiliate tag when shown to adults |
| `image_url` | `text` |  |
| `price_cents` | `int` |  |
| `notes` | `text` | Size, color |
| `claimed_at` | `timestamptz` | Hidden from the list owner |
| `claimed_by_name` | `text` | Visible to other guests, never to the owner |
| `claim_token_hash` | `text` | Lets the claimer undo a claim without an account |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |

- Owners read items through a view that omits the claim columns, so claims stay spoiler-free.

#### Parent-Only Deals & Attribution

##### `parent_deal_preferences`

A parent's opt-in choices for deals and sponsored placements.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `member_id` | `uuid → family_members` | Must be a parent, enforced by trigger and RLS |
| `deals_opt_in` | `boolean` | Default false |
| `sponsored_ingredients_opt_in` | `boolean` | Default false |
| `preferred_categories` | `text[]` |  |
| `updated_at` | `timestamptz` |  |

##### `affiliate_events`

Clicks, cart adds, and orders attributed to Instacart, Walmart, Amazon, Kroger, or Chicory.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid PK` |  |
| `family_id` | `uuid → families` | Tenant key |
| `member_id` | `uuid → family_members` | Must be a parent |
| `network` | `text` | instacart \| walmart \| amazon \| kroger \| chicory \| ibotta |
| `event_type` | `text` | impression \| click \| add_to_cart \| order |
| `grocery_order_run_id` | `uuid NULL` | Links back to the run that generated the link |
| `external_ref` | `text` | Network transaction id |
| `order_value_cents` | `int` |  |
| `commission_cents` | `int` |  |
| `occurred_at` | `timestamptz` |  |

- An insert trigger rejects any member_id whose role is not parent, and RLS allows parents only. Child activity is never tracked for ads.

## Security & Supabase RLS Matrix

Scoped guest links never query tables directly; a server endpoint checks the hashed token and returns only the scoped rows. The background worker uses the service role.

| Domain | Parent | Child | Scoped guest link | Background worker |
| --- | --- | --- | --- | --- |
| Families & members | Read/write family settings; manage members and PINs | Read family and members | No access | Full (jobs, invites) |
| Invites | Create and revoke family invites | No access | No access | Validate and redeem codes |
| Subscriptions | Read own family | No access | No access | Write from Stripe webhooks |
| Recipes & recipe ingredients | Full CRUD; archive | Read | No access | Write AI extraction results |
| Canonical ingredients (global) | Read | Read | No access | Create and merge dictionary entries |
| Meal weeks & plan entries | Open/close voting; set the plan | Read | No access | Create next week |
| Meal votes | Vote; read all family votes | Add/remove own votes while voting; read | No access | Tally winners |
| Shopping lists & items | Full CRUD; pantry toggle | Read; check off items | No access | Build list from plan |
| Grocer connections | Read metadata; connect/disconnect | No access | No access | Resolve Vault refs for runs |
| Store product cache | Read/write family matches | Read | No access | Read/write during runs |
| Grocery order runs | Start runs; approve checkout | Read status only | No access | Update status, Live View, costs |
| Calendar sources & events (P2) | Full CRUD | Read events not marked parents_only | No direct access | Poll feeds; write events |
| Calendar share links (P2) | Create and revoke | No access | Scoped read via server endpoint only | Validate tokens |
| UPC catalog cache (global, P2) | Read | Read | No access | Fill cache from lookups |
| Household items (P2) | Full CRUD | Read; scan to look up | No access | Reorder reminders |
| AI intake messages (P3) | Read and review | No access | No access | Receive email; parse |
| Wish lists & items (P3) | Read all; manage | Manage own list; never sees claims | Read shared list; claim via token | Render share links |
| Deal preferences (P3) | Manage own opt-ins | Blocked | No access | Read for ad serving |
| Affiliate events (P3) | Read own family | Blocked | No access | Record network callbacks |

### Core RLS helper pattern

- `private.current_member_ids()` resolves the caller to family_members rows: by `auth.uid()` for accounts, or by a `member_id` claim in the JWT `app_metadata` for parent-managed child device sessions.
- `private.is_family_member(family_id)` is true when one of those member rows belongs to the family; most read policies use it.
- `private.is_family_parent(family_id)` adds `role = 'parent'`; management, billing, grocer, and deal policies use it.
- All helpers are `security definer` with a fixed `search_path`, so policies on `family_members` don't recurse.
- The background worker uses the service role, which bypasses RLS, so every worker query still filters by `family_id` explicitly.

## Starter SQL (Phase 1)

A bootstrap for a coding agent. Review it and run it on a Supabase dev project before production. The read/parent-write policy pair shown for `recipes` should be repeated for `recipe_ingredients`, `meal_weeks`, `meal_plan_entries`, `shopping_lists`, and `shopping_list_items`.

### Identity, access & billing

```sql
-- Famfare Phase 1 starter migration (Postgres / Supabase)
create extension if not exists pgcrypto;

-- ---------- Identity ----------
create table families (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  owner_user_id     uuid not null references auth.users(id),
  timezone          text not null default 'America/Chicago',
  week_starts_on    smallint not null default 0 check (week_starts_on between 0 and 6),
  intake_email_slug text unique,                -- reserved for Phase 3 AI intake
  settings          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  archived_at       timestamptz
);

create table family_members (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references families(id) on delete cascade,
  user_id      uuid references auth.users(id) on delete set null,   -- NULL for children
  role         text not null check (role in ('parent','child','guest')),
  display_name text not null,
  avatar_url   text,
  color        text,
  birth_year   smallint,
  pin_hash     text,                                                -- hashed child PIN only
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  archived_at  timestamptz,
  unique (id, family_id)                                            -- target for composite FKs
);
create unique index family_members_user_family_uq on family_members (user_id, family_id) where user_id is not null;
create index family_members_family_idx on family_members (family_id) where archived_at is null;
create index family_members_user_idx on family_members (user_id) where user_id is not null;

create table family_invites (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid references families(id) on delete cascade,
  kind                 text not null default 'family_join' check (kind in ('family_join','founding_family')),
  code_hash            text not null unique,
  invited_email        text,
  role                 text not null default 'child' check (role in ('parent','child','guest')),
  created_by_member_id uuid,
  grants_plan          text check (grants_plan in ('free','pro','founding_free_for_life')),
  max_uses             int not null default 1,
  use_count            int not null default 0,
  expires_at           timestamptz,
  accepted_at          timestamptz,
  revoked_at           timestamptz,
  created_at           timestamptz not null default now(),
  check (kind = 'founding_family' or family_id is not null),
  foreign key (created_by_member_id, family_id) references family_members (id, family_id)
);
create index family_invites_family_idx on family_invites (family_id);

create table subscriptions (
  id                            uuid primary key default gen_random_uuid(),
  family_id                     uuid not null unique references families(id) on delete cascade,
  plan                          text not null default 'free' check (plan in ('free','pro','founding_free_for_life')),
  status                        text not null default 'active' check (status in ('active','trialing','past_due','canceled')),
  billing_interval              text check (billing_interval in ('month','year')),
  monthly_grocer_run_limit      int not null default 0,
  grocer_runs_used_this_period  int not null default 0,
  period_started_at             timestamptz not null default now(),
  stripe_customer_id            text unique,
  stripe_subscription_id        text unique,
  current_period_end            timestamptz,
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now()
);
```

### Meal library, voting & meal plan

```sql
-- ---------- Meal library & normalization ----------
create table recipes (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references families(id) on delete cascade,
  title                text not null,
  description          text,
  servings             numeric(6,2),
  prep_minutes         int,
  cook_minutes         int,
  instructions         jsonb not null default '[]'::jsonb,
  meal_slots           text[] not null default '{}',
  tags                 text[] not null default '{}',
  image_url            text,
  source_type          text not null default 'manual' check (source_type in ('manual','url','photo','import')),
  source_url           text,
  source_name          text,
  raw_extract_json     jsonb,                   -- untouched AI output + model/prompt version
  extraction_status    text not null default 'done' check (extraction_status in ('pending','done','needs_review','failed')),
  created_by_member_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  archived_at          timestamptz,
  unique (id, family_id),
  foreign key (created_by_member_id, family_id) references family_members (id, family_id)
);
create index recipes_family_active_idx on recipes (family_id) where archived_at is null;

-- Global dictionary (no family_id)
create table canonical_ingredients (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique,
  aliases           text[] not null default '{}',
  category          text,
  default_unit      text,
  default_unit_kind text check (default_unit_kind in ('count','mass','volume')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index canonical_ingredients_aliases_idx on canonical_ingredients using gin (aliases);

create table recipe_ingredients (
  id                      uuid primary key default gen_random_uuid(),
  family_id               uuid not null references families(id) on delete cascade,
  recipe_id               uuid not null,
  canonical_ingredient_id uuid references canonical_ingredients(id),
  raw_text                text not null,
  quantity                numeric(10,3),
  unit                    text,
  unit_kind               text check (unit_kind in ('count','mass','volume')),
  quantity_base           numeric(12,3),        -- grams or ml, for clean summation
  preparation             text,
  is_optional             boolean not null default false,
  sort_order              int not null default 0,
  foreign key (recipe_id, family_id) references recipes (id, family_id) on delete cascade
);
create index recipe_ingredients_recipe_idx on recipe_ingredients (family_id, recipe_id, sort_order);
create index recipe_ingredients_canonical_idx on recipe_ingredients (canonical_ingredient_id);

-- ---------- Weekly voting & meal plan ----------
create table meal_weeks (
  id                     uuid primary key default gen_random_uuid(),
  family_id              uuid not null references families(id) on delete cascade,
  week_start             date not null,
  status                 text not null default 'draft' check (status in ('draft','voting','planned','locked')),
  voting_opens_at        timestamptz,
  voting_closes_at       timestamptz,
  finalized_at           timestamptz,
  finalized_by_member_id uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (family_id, week_start),
  unique (id, family_id),
  foreign key (finalized_by_member_id, family_id) references family_members (id, family_id)
);

create table meal_votes (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references families(id) on delete cascade,
  meal_week_id uuid not null,
  recipe_id    uuid not null,
  member_id    uuid not null,
  meal_slot    text not null check (meal_slot in ('breakfast','lunch','dinner','snack')),
  day_of_week  smallint check (day_of_week between 0 and 6),   -- NULL = slot-level vote
  rank         smallint not null default 1,
  created_at   timestamptz not null default now(),
  foreign key (meal_week_id, family_id) references meal_weeks (id, family_id) on delete cascade,
  foreign key (recipe_id, family_id)    references recipes (id, family_id),
  foreign key (member_id, family_id)    references family_members (id, family_id)
);
create unique index meal_votes_one_per_member_uq
  on meal_votes (meal_week_id, member_id, recipe_id, meal_slot, coalesce(day_of_week, -1));
create index meal_votes_tally_idx on meal_votes (family_id, meal_week_id, meal_slot, recipe_id);

create table meal_plan_entries (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references families(id) on delete cascade,
  meal_week_id         uuid not null,
  plan_date            date not null,
  meal_slot            text not null check (meal_slot in ('breakfast','lunch','dinner','snack')),
  recipe_id            uuid,
  custom_label         text,
  servings             numeric(6,2),
  vote_count           int,
  chosen_by_member_id  uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (recipe_id is not null or custom_label is not null),
  foreign key (meal_week_id, family_id) references meal_weeks (id, family_id) on delete cascade,
  foreign key (recipe_id, family_id)    references recipes (id, family_id),
  foreign key (chosen_by_member_id, family_id) references family_members (id, family_id)
);
create unique index meal_plan_entries_slot_uq
  on meal_plan_entries (meal_week_id, plan_date, meal_slot, coalesce(recipe_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index meal_plan_entries_family_date_idx on meal_plan_entries (family_id, plan_date);
```

### Shopping lists & grocery automation

```sql
-- ---------- Shopping lists & grocery automation ----------
create table shopping_lists (
  id                   uuid primary key default gen_random_uuid(),
  family_id            uuid not null references families(id) on delete cascade,
  meal_week_id         uuid,
  name                 text not null,
  status               text not null default 'draft' check (status in ('draft','active','ordered','archived')),
  created_by_member_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  archived_at          timestamptz,
  unique (id, family_id),
  foreign key (meal_week_id, family_id) references meal_weeks (id, family_id),
  foreign key (created_by_member_id, family_id) references family_members (id, family_id)
);
create index shopping_lists_family_idx on shopping_lists (family_id, created_at desc);

create table grocer_connections (
  id                       uuid primary key default gen_random_uuid(),
  family_id                uuid not null references families(id) on delete cascade,
  provider                 text not null check (provider in ('instacart','cub_foods','target','coborns','walmart','kroger')),
  connection_method        text not null check (connection_method in ('api','affiliate_link','browser_agent')),
  browserbase_context_ref  text,     -- Vault secret id, never a password
  oauth_token_ref          text,     -- Vault secret id
  store_location_id        text,
  status                   text not null default 'connected' check (status in ('connected','needs_reauth','disconnected')),
  connected_by_member_id   uuid,
  last_used_at             timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (id, family_id),
  unique (family_id, provider),
  foreign key (connected_by_member_id, family_id) references family_members (id, family_id)
);

create table store_product_cache (
  id                      uuid primary key default gen_random_uuid(),
  family_id               uuid not null references families(id) on delete cascade,
  provider                text not null check (provider in ('instacart','cub_foods','target','coborns','walmart','kroger')),
  canonical_ingredient_id uuid references canonical_ingredients(id),
  upc                     text,                 -- reserved for Phase 2 household items
  product_name            text not null,
  product_url             text,
  sku                     text,
  package_size            text,
  last_price_cents        int,
  match_confidence        numeric(4,3),
  last_verified_at        timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (id, family_id),
  check (canonical_ingredient_id is not null or upc is not null)
);
create unique index store_product_cache_ingredient_uq
  on store_product_cache (family_id, provider, canonical_ingredient_id) where canonical_ingredient_id is not null;
create unique index store_product_cache_upc_uq
  on store_product_cache (family_id, provider, upc) where upc is not null;

create table shopping_list_items (
  id                               uuid primary key default gen_random_uuid(),
  family_id                        uuid not null references families(id) on delete cascade,
  shopping_list_id                 uuid not null,
  canonical_ingredient_id          uuid references canonical_ingredients(id),
  display_name                     text not null,
  quantity                         numeric(10,3),
  unit                             text,
  category                         text,
  already_have                     boolean not null default false,   -- pantry toggle
  is_checked                       boolean not null default false,
  source_recipe_ids                uuid[] not null default '{}',
  preferred_store_product_cache_id uuid,
  added_by_member_id               uuid,
  notes                            text,
  created_at                       timestamptz not null default now(),
  updated_at                       timestamptz not null default now(),
  foreign key (shopping_list_id, family_id) references shopping_lists (id, family_id) on delete cascade,
  foreign key (preferred_store_product_cache_id, family_id) references store_product_cache (id, family_id),
  foreign key (added_by_member_id, family_id) references family_members (id, family_id)
);
create index shopping_list_items_list_idx on shopping_list_items (family_id, shopping_list_id, category);

create table grocery_order_runs (
  id                     uuid primary key default gen_random_uuid(),
  family_id              uuid not null references families(id) on delete cascade,
  shopping_list_id       uuid not null,
  grocer_connection_id   uuid,
  requested_by_member_id uuid,
  status                 text not null default 'queued'
                         check (status in ('queued','running','awaiting_parent_checkout','completed','failed')),
  instacart_list_url     text,
  live_view_url          text,
  browserbase_session_id text,
  items_total            int,
  items_added            int,
  substitutions          jsonb not null default '[]'::jsonb,
  browser_minutes        numeric(8,2),
  llm_tokens_used        int,
  estimated_cost_cents   int,
  error_message          text,
  queued_at              timestamptz not null default now(),
  started_at             timestamptz,
  finished_at            timestamptz,
  foreign key (shopping_list_id, family_id) references shopping_lists (id, family_id),
  foreign key (grocer_connection_id, family_id) references grocer_connections (id, family_id),
  foreign key (requested_by_member_id, family_id) references family_members (id, family_id)
);
create index grocery_order_runs_family_idx on grocery_order_runs (family_id, queued_at desc);
create index grocery_order_runs_queue_idx on grocery_order_runs (status, queued_at) where status = 'queued';
```

### RLS helpers & sample policies

```sql
-- ---------- RLS helpers ----------
-- security definer avoids recursive RLS on family_members.
create schema if not exists private;

-- Members linked to an auth user, plus child device sessions whose JWT
-- carries member_id in app_metadata (issued server-side after a parent unlocks the device).
create or replace function private.current_member_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select m.id from family_members m
   where m.archived_at is null
     and (m.user_id = auth.uid()
          or m.id = nullif(auth.jwt() -> 'app_metadata' ->> 'member_id', '')::uuid)
$$;

create or replace function private.is_family_member(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from family_members m
     where m.family_id = fid and m.id in (select private.current_member_ids())
  )
$$;

create or replace function private.is_family_parent(fid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from family_members m
     where m.family_id = fid and m.role = 'parent'
       and m.id in (select private.current_member_ids())
  )
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- ---------- Enable RLS ----------
alter table families              enable row level security;
alter table family_members        enable row level security;
alter table family_invites        enable row level security;
alter table subscriptions         enable row level security;
alter table recipes               enable row level security;
alter table canonical_ingredients enable row level security;
alter table recipe_ingredients    enable row level security;
alter table meal_weeks            enable row level security;
alter table meal_votes            enable row level security;
alter table meal_plan_entries     enable row level security;
alter table shopping_lists        enable row level security;
alter table shopping_list_items   enable row level security;
alter table grocer_connections    enable row level security;
alter table store_product_cache   enable row level security;
alter table grocery_order_runs    enable row level security;

-- ---------- Sample policies ----------
create policy families_read on families for select to authenticated
  using (private.is_family_member(id));
create policy families_parent_update on families for update to authenticated
  using (private.is_family_parent(id)) with check (private.is_family_parent(id));

create policy members_read on family_members for select to authenticated
  using (private.is_family_member(family_id));
create policy members_parent_write on family_members for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

create policy invites_parent_all on family_invites for all to authenticated
  using (family_id is not null and private.is_family_parent(family_id))
  with check (family_id is not null and private.is_family_parent(family_id));

create policy subscriptions_parent_read on subscriptions for select to authenticated
  using (private.is_family_parent(family_id));   -- writes only via service role (Stripe webhook)

-- Recipes: members read; parents write. Repeat this pair for recipe_ingredients,
-- meal_weeks, meal_plan_entries, shopping_lists, shopping_list_items.
create policy recipes_read on recipes for select to authenticated
  using (private.is_family_member(family_id));
create policy recipes_parent_write on recipes for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

create policy canonical_read on canonical_ingredients for select to authenticated using (true);

-- Votes: everyone in the family reads; a member writes only their own votes while voting is open.
create policy votes_read on meal_votes for select to authenticated
  using (private.is_family_member(family_id));
create policy votes_insert_own on meal_votes for insert to authenticated
  with check (
    private.is_family_member(family_id)
    and member_id in (select private.current_member_ids())
    and exists (select 1 from meal_weeks w where w.id = meal_week_id and w.status = 'voting')
  );
create policy votes_delete_own on meal_votes for delete to authenticated
  using (
    private.is_family_parent(family_id)
    or (member_id in (select private.current_member_ids())
        and exists (select 1 from meal_weeks w where w.id = meal_week_id and w.status = 'voting'))
  );

-- Parent-only: grocer connections and their secret references.
create policy grocer_parent_all on grocer_connections for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

create policy product_cache_read on store_product_cache for select to authenticated
  using (private.is_family_member(family_id));
create policy product_cache_parent_write on store_product_cache for all to authenticated
  using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id));

create policy runs_read on grocery_order_runs for select to authenticated
  using (private.is_family_member(family_id));
create policy runs_parent_insert on grocery_order_runs for insert to authenticated
  with check (private.is_family_parent(family_id));   -- status updates come from the worker (service role)
```

## Open Decisions

1. Child sessions: a JWT `member_id` claim (as drafted) or routing all child actions through server endpoints that use the service role.
2. Voting granularity: slot-level votes for the week (`day_of_week` NULL) or per-day votes. The schema supports both.
3. Whether kids may propose recipes or only vote on the parent's library.
4. Where secrets live: Supabase Vault is assumed for Browserbase Context, OAuth, and ICS URL references.

**Next step.** Once these are settled, the Phase 1 SQL can become the first Supabase migration, and each MVP screen can be designed directly from the tables above.
