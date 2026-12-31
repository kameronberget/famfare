# Famfare

The family PWA for Famfare: weekly family meal voting that turns into a shopping list and grocery
order. See [docs/PLAN.md](docs/PLAN.md) for the product plan.

Stack: Next.js (App Router, TypeScript, Tailwind) and Supabase (Postgres with row-level security).

## Local development

Requires Node 22+ and Docker Desktop (running).

```bash
npm install
npm run db:start      # starts local Supabase, applies migrations and seed
cp .env.example .env.local
npm run dev           # http://localhost:3000
```

Local services:

| Service | URL |
|---|---|
| App | http://localhost:3000 |
| Supabase API | http://127.0.0.1:54321 |
| Supabase Studio | http://127.0.0.1:54323 |
| Mailpit (auth emails) | http://127.0.0.1:54324 |

Demo login (seeded): `dev@famfare.local` / `famfare-dev`. The Dev Family has two kid profiles,
Maya (PIN `1234`) and Leo (avatar only), nine recipes, this week already planned (so a shopping
list can be built), next week's ballot open for voting (Maya has already voted), and a few pantry
staples and always-have items.

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest): ingredient parsing, week dates, plan suggestions, list building, Instacart client, push delivery and reminders |
| `npm run lint` | ESLint |

## Accounts and profiles

| Route | What it does |
|---|---|
| `/signup`, `/login` | Parent email + password accounts. Both honor `?next=` for returning to an invite. |
| `/onboarding` | Create the family (one family per login). |
| `/family` | Parent-only: add/edit kids, set or clear PINs, co-parent invite links, rename, leave or delete. |
| `/who` | "Who's using Famfare?" picker for the shared family device. |
| `/invite/[token]` | Preview and accept a co-parent invite (single-use, 7 days). |

How profiles work on a device:

- The device stays signed in as a parent. Picking a kid sets the `ff_member` cookie; kids with a
  PIN enter it on a keypad, kids without one switch in with a tap.
- In kid mode, parent-only pages redirect to `/who`. Switching back to the parent asks for the
  parent's password.

Kids' own devices sign in without a parent session:

- In Family → Kids → a kid → "Sign in a device", a parent gets a one-time code (8 characters, valid
  10 minutes) and a QR code for `/kid-login?code=…`. The kid scans it, or types the code at
  `/kid-login` (needed on iPhone/iPad when Famfare is on the Home Screen, which doesn't share
  Safari's sign-in).
- Redeeming it (`src/lib/kid-devices.ts`) creates an auth user just for that device, with the kid's
  `member_id` in its `app_metadata`, and registers it in `kid_devices`. `private.current_member_ids()`
  treats that session as the kid, and only while the device is registered, so every policy applies
  with kid rights and none of a parent's. Kid devices can't create or join families (triggers).
- The QR code carries a long random token (192 bits); only the typed code is short. Sign-in
  attempts are limited to 10 per network per 10 minutes (`allow_kid_login_attempt`), and parents
  get a push notification whenever a kid device signs in.
- Parents see each kid's devices and can sign one out; that deletes the device's account and ends
  its access immediately. Signing out on the device does the same.

- `src/proxy.ts` sends signed-out visitors to `/login`. `src/lib/dal.ts` is the server-side data
  access layer (`requireUser`, `requireFamily`, `requireParentMode`); server actions re-check it.

## Meals and voting

| Route | What it does |
|---|---|
| `/recipes` | The family meal library, filterable by meal. Everyone can browse; parents add and edit. |
| `/recipes/new`, `/recipes/[id]/edit` | Parent-only recipe form. Ingredient lines are parsed (quantity, unit, base grams/ml) and matched to `canonical_ingredients`. Photos go to the private `recipe-photos` bucket. |
| `/vote` | The open ballot. Whoever is using the device taps the meals they want; tallies update live. |
| `/plan` | Parent-only: start a week's ballot, pick its options, open/close voting, veto, then turn the votes into a day-by-day plan (pre-filled by most votes, with ties flagged). |
| `/` | Home: vote call-to-action and the planned week. |
| `/rate` | Whoever is using the device gives meals from the past 7 days 1–5 stars. |
| `/chores` | Kids: today's chores and extra (pool) chores, with "Done!". Parents: add chores with points; assign them to kids on their own days (e.g. one kid Mon/Wed/Fri, another Sun/Tue/Thu/Sat) or put them in the pool for any kid; mark chores done or undo them for any day in the past week. |
| `/points` | Kids: their points, level, badges, and "I want to help!" on upcoming planned meals. Parents: approve cooking asks, confirm afterwards that the kid cooked, and see every kid's standing. |

**Kids' points** come only from database triggers (`*_kid_points.sql`), so they can't be faked
from the app: voting (5, once per week), rating a meal (2), "we're out" in Our Stuff (3, once per
item per day), helping cook (20, when a parent confirms), and chores (the chore's own points, when
it's marked done; pool chores pay one kid per day). Undoing the action takes the points
back. Levels and badges are computed in `src/lib/kid-points.ts`, whose `POINTS` must match the
trigger values.

**Meal scores** (`src/lib/meal-scores.ts`): each meal gets a 0–100 family score that blends star
ratings (60%) with how often people vote yes when it's on a ballot (40%). Votes count only from
people who voted in that slot that week. Both signals favor recent weeks (180-day half-life) and are
smoothed toward the family's own average, so a single rating can't make a meal the top pick, while
meals voted for week after week rise steadily. Scores show on meal pages and cards, and under the
"Family favorites" filter. `plannerMeals()` is the compact per-meal summary meant for the AI meal
planner.

## Shopping list and ordering

| Route | What it does |
|---|---|
| `/list` | The week's shopping list, built from the plan: recipes scaled to planned servings, the same ingredient merged across meals (compatible units only), converted to US shopping units and grouped by aisle. Everyone can check items off; parents mark "have it", add items, rebuild and order. |
| `/list/pantry` | Parent-only pantry memory: staples added to every list, and always-have items pre-marked "already have". |

Rebuilding a list keeps hand-added items and anything already checked off or marked as had.

**Store carts: Coborn's and Cub** (`BROWSERBASE_API_KEY`, `BROWSERBASE_PROJECT_ID`, `ANTHROPIC_API_KEY`):

Both stores run on the same online storefront platform, so they share one set of page scripts
(`src/lib/grocers/storefront.ts`); each store is just a name and address in `stores.ts`. Another
store on that platform is one more entry there.

- Connect once from the store's "Fill my … cart" panel on the list: a Browserbase browser opens
  in Live View and the parent signs in to their own account there (Famfare never sees the
  password). The signed-in profile is a Browserbase Context, saved on `grocer_connections`.
- "Add N items to …" runs in the background (`src/lib/grocers/grocer-run.ts`): plain code searches
  the store for each item and reads the top results; one Claude call picks the product and
  quantity for the whole list (`match.ts`); plain code clicks Add and + and checks the card's
  quantity. Stagehand's AI is only a fallback when a button can't be found. Picks are cached in
  `store_product_cache` as next time's "usual". The parent then checks out in the store's app or
  website, where the cart already is.
- Progress and results (added, not found, prices) show on the list; `grocery_order_runs` records
  browser minutes and model tokens per run.
- Getting the right product: the matcher follows the family's **Shopping preferences** (Family →
  Where we shop) and the family's usual pick, and says when it isn't sure; unsure items go to
  **Needs your pick** instead of the cart. Each item keeps the store's options (with photos), so a
  parent can **Change** a pick. Every pick is saved as the usual right away (`store_product_cache`,
  by ingredient or by item name), and "Update my cart" applies picks and changes in one short
  background run (`applyGrocerChanges`).

**Instacart.** With `INSTACART_API_KEY` set (see `.env.example`), "Order on Instacart" creates an
Instacart shopping-list page (`POST /idp/v1/products/products_link`) from the items you don't
already have, opens it, and records a `grocery_order_runs` row. `INSTACART_ENV=production` switches
from the development API. Without a key, the list offers "Copy list" instead.

### Recipe import

`/recipes/import` (parent-only) adds recipes from a link, a photo of a recipe card, or pasted text.
The installed app is also a share target, so links and text can be shared into it from other apps.

1. **Links** are fetched server-side (`src/lib/recipe-import/fetch-page.ts`): http(s) only, default
   ports, every redirect re-checked, and private, loopback, link-local and metadata addresses blocked.
   Pages with schema.org `Recipe` JSON-LD (most recipe sites) are read directly, with no AI call.
2. **Everything else** (pages without markup, photos, pasted text) goes to Claude
   (`claude-opus-5-5`, structured output against `ImportedRecipeSchema`, server-side refusal
   fallback). Needs `ANTHROPIC_API_KEY`; free-plan families get 10 of these a month.
3. Ingredient lines are parsed and matched to `canonical_ingredients` in code, like manual entry.
   The recipe is saved as `needs_review` with the raw extraction, model and token usage in
   `raw_extract_json`, and opens in the editor; saving it marks it reviewed.

Live updates: vote and option changes touch their `meal_weeks` row (a database trigger), and
`src/components/live-refresh.tsx` re-renders the page on Supabase Realtime changes to it (and
likewise for `shopping_lists`).

## Our Stuff

`/stuff` is the family's drawer of exact repeat buys (furnace filter, the shampoo everyone likes,
motor oil): brand, size, "which one exactly", where you buy it, a photo, and a restock interval.

- **Adding** (parents): scan the barcode with the camera (the browser's `BarcodeDetector`, with a
  ZXing fallback for Safari), type it, or upload a photo with a barcode in it. `/api/upc/[code]`
  validates the check digit and looks it up once for everyone: the global `upc_catalog_cache`,
  then Open Food/Beauty/Products Facts, then UPCitemdb's free tier (about 100 lookups a day; use
  a paid key in production). Found products are cached for 90 days, misses for 7.
- **"We're out"** (anyone, including kids): `set_household_item_needed` marks it and puts it on
  the family's current shopping list right away. On a shared device it credits the child using it.
- **Restocks:** items due within a week, or marked "we're out", are added when a list is built or
  rebuilt. Ticking one off in the store records the purchase (a database trigger).

## Offline and notifications

**Offline.** `public/sw.js` is a small hand-written service worker (Serwist's Turbopack
integration doesn't support Cache Components yet). It registers in production builds, or in dev
with `NEXT_PUBLIC_ENABLE_SW=1`.

- Family pages (`/`, `/list`, `/vote`, `/recipes`, recipe pages) are saved for offline use: on
  each visit and ahead of time from `OfflineWarmup`. Parent-only pages are never cached, and saved
  pages are cleared on sign-out and on the profile picker. Uncached pages show `public/offline.html`.
- List check-offs post to `/api/list-items/[id]/check`. Offline, the service worker queues them in
  IndexedDB and replays them via Background Sync, the `online` event, or the next app launch.
- `experimental.useOffline` keeps navigations and Server Actions pending while offline and retries
  them; `OfflineBanner` shows when the browser reports being offline.

To try it locally: `npm run build && npx next start -p 3001`, sign in, open the list, then stop the
server and reload.

**Notifications** (Web Push, VAPID keys in `.env.local`):

| When | Who | Sent from |
|---|---|---|
| A parent opens voting | Every device in the family | `openVoting` |
| Voting night reminder | Families with an open ballot, naming who hasn't voted | `GET /api/cron/vote-reminders` |
| A week is planned (first time only) | Every device in the family | `savePlan` |

Parents turn notifications on per device under Family → This device (iPhone requires adding the
app to the Home Screen first). Schedule the reminder with any cron that sends
`Authorization: Bearer $CRON_SECRET`, e.g. Vercel Cron, or locally:
`curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/vote-reminders`.

**Email and calendar** (Google and Microsoft OAuth apps, see `.env.example`):

Parents connect Gmail, Outlook.com or Microsoft 365 under Family → Email & calendar. Tokens live in
Supabase Vault. Two scheduled jobs, authorized the same way as the reminder:

| Job | Suggested schedule | What it does |
|---|---|---|
| `GET /api/cron/mail-scan` | Every 2–4 hours | Reads new inbox mail with Claude (`ANTHROPIC_API_KEY`) and suggests events. Only the parent whose mailbox it read sees them, on `/calendar` |
| `GET /api/cron/calendar-sync` | Every 15–30 minutes | Copies each calendar a parent shared (details or busy only) into the family calendar for the next 60 days |

Parents can also run either one for their own accounts: "Check my email" on `/calendar`, "Sync now"
under Family.

Events added by hand on `/calendar/new` can also be copied to the parent's own Google or Outlook
calendars (needs Google's `calendar.events` and Microsoft's `Calendars.ReadWrite` permissions;
accounts connected before that are asked to reconnect). Removing the event in Famfare removes the
copies too.

**Team & school calendars:** on `/calendar`, a parent adds an iCal link (TeamReach, TeamSnap,
GameChanger, a school). Wrapped links (Outlook Safe Links, Google redirects) and `webcal://` are
unwrapped (`src/lib/calendar-sync/ics.ts`), and the link is fetched with the same safety checks as
recipe links (`src/lib/public-fetch.ts`). Events for the next six months are synced into the family
calendar, tagged with who the feed is for and its kind (sports by default); repeating events and
their one-off changes are expanded with ical.js, and times are converted with the family's
timezone rules. Feeds sync when added, on "Sync now", and with `/api/cron/calendar-sync`.

**Calendar feed:** a parent makes the family's private iCalendar link under "Show it in other apps"
on `/calendar` (`GET /api/calendar-feed/{token}.ics`, no sign-in). It has family events from two
months back to a year ahead, never parents-only ones. Only the token's hash is stored, so the link
is shown once; making a new one turns the old one off.

## Database

| Command | What it does |
|---|---|
| `npm run db:reset` | Rebuild the local DB from `supabase/migrations` and `supabase/seed.sql` |
| `npm run db:test` | Run the pgTAP RLS tests in `supabase/tests` |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` after schema changes |
| `npm run db:stop` | Stop the local stack |

Create a new migration with `npx supabase migration new <name>`.

### Data model

The schema follows [docs/DATABASE.md](docs/DATABASE.md) (Phase 1). Differences from the blueprint:

- **meal_week_options** (added): the parent-picked ballot for each slot. Votes must match an
  un-vetoed option while the week is `voting`.
- **family_members.pin_hash** is never readable or writable through the API (column grants). Use
  the `set_member_pin`, `clear_member_pin`, `verify_member_pin` and `family_pin_status` RPCs.
- A parent can cast votes for a child on a shared device (`private.can_vote_as`).
- Families, invites, joining and leaving go through RPCs (`create_family`, `create_family_invite`,
  `get_invite_preview`, `accept_family_invite`, `leave_family`). Invite codes are stored hashed, so
  a link is shown only once.
- Members, recipes and lists are archived (`archived_at`), not deleted, so history stays intact.
- **pantry_items** (added): pantry memory (`staple` / `always_have`). It's a table rather than
  `families.settings`, which the blueprint reserves for UI preferences.
- Children check items off through the `set_list_item_checked` RPC; other list changes are
  parent-only.
- **upc_catalog_cache**, **household_items** (Phase 2 tables from the blueprint), plus
  `household_items.needed_at`/`needed_by_member_id`/`size`/`where_to_buy`, and
  `shopping_list_items.household_item_id` (nullable) to link list lines back to the product.
- **push_subscriptions** (added): one row per device with notifications on. Each user sees only
  their own; sending uses the service role (`src/lib/supabase/admin.ts`), filtered by family.
- Item, vote and option changes touch their parent row (`shopping_lists`, `meal_weeks`) so
  Realtime can announce deletes, which it can't filter by family.

Open decisions settled so far: slot-level voting with parent-picked options (#2), and kids vote
but don't add recipes (#3). Child sessions currently use the shared-device cookie; the RLS helpers
also accept a JWT `member_id` claim for future child device sessions (#1).

### Supabase clients

- `src/lib/supabase/client.ts`: for Client Components
- `src/lib/supabase/server.ts`: for Server Components, Server Actions and Route Handlers
- `src/proxy.ts`: refreshes the auth session cookie on each request
