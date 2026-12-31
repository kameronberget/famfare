# Famfare: family lifestyle app plan

Famfare, the chosen name, with the product roadmap, go-to-market plan, monetization model and two-surface tech stack (marketing site plus family PWA) for Kameron's family lifestyle app, starting with weekly family meal voting.

## Contents

- [Recommendation](#recommendation)
- [Name: Famfare](#name-famfare)
- [Product roadmap](#product-roadmap)
- [Grocery ordering approach](#grocery-ordering-approach)
- [Go-to-market](#go-to-market)
  - [Growth loops](#growth-loops)
  - [Launch sequence](#launch-sequence)
  - [Founding Families: Free for Life](#founding-families-free-for-life)
  - [Low-cost visibility engine](#low-cost-visibility-engine)
  - [TikTok viral playbook](#tiktok-viral-playbook)
  - [18–24 month growth pace](#1824-month-growth-pace)
- [Competition and positioning](#competition-and-positioning)
- [Monetization and deal engine](#monetization-and-deal-engine)
- [Tech stack and architecture](#tech-stack-and-architecture)
- [Watchouts](#watchouts)
- [Next steps](#next-steps)
- [Sources](#sources)

## Recommendation

> **Launch as Famfare: family fare for everyday family life.**
>
> Start with one weekly ritual, the family meal vote, and grow it into the family home base. Ship a separate marketing site for the waitlist and a family PWA for the product.

The wedge is a meal planner the whole family takes part in: parents build a library of meals the family already loves, everyone votes on breakfast, lunch and dinner each week, and the winning plan becomes a pantry-aware shopping list and a grocery order. Voting gives kids a reason to open the app, which is what most meal planners lack, and the list-to-order step is what saves parents time.

Two research findings shape the plan. Mealime shut down on October 21, 2026, leaving meal-planning users looking for a new home. And voting alone is not unique: FamilyPlate already markets family meal voting, so the differentiation is the family-owned meal library, breakfast and lunch alongside dinner, kid profiles, local-grocer ordering, and the path to calendar, Our Stuff and extended family.

## Name: Famfare

*Alternatives were screened with web searches on Dec 23, 2026. This is not a trademark clearance; run a USPTO search and check domains and social handles before committing.*

| Name | Status | Tagline | Notes |
| --- | --- | --- | --- |
| Famfare | Chosen | Family fare for everyday family life. | Short and warm. “Fare” starts with food and meals, and the name reads naturally as the app grows into calendar, Our Stuff, sports and wish lists. Open item: verify in trademark clearance that the small food brand using “Famfare” on a menu does not conflict; no app found under the name. |
| Supperfolk | Alternative | Dinner decided, together. | Warm and easy to say, but “supper” ties it more closely to meals than to a broader family hub. No competing family or meal app found. |
| Kinbasket | Alternative | From family vote to full basket. | Ties the vote to the shopping outcome and stretches to Our Stuff restocks. No app or product found. |
| Voteplate | Alternative | Every plate gets a vote. | Names the signature feature directly and is catchy with kids, but descriptive and harder to trademark. |

Names dropped because a family or meal product already uses them or something close: KinTable (kintable.ai, an enterprise product, plus the KinToTable recipe app), Kinly (family calendar apps), Hearthly (family chore app with meals), KinPlate (family meal delivery), Sunday Table and Supper (meal apps), and FamPlan (family week planner).

## Product roadmap

### Phase 1 · MVP: family meal planning and grocery

Make the weekly “what’s for dinner” decision fun for the whole family and turn the result into a shopping list and a grocery order in minutes.

- **Accounts — Parent-owned family account with kid profiles.** Parents create the family, invite a co-parent, and add children as managed profiles with a kid-friendly PIN or avatar login. Kids get no email address, no ads and no purchases.
- **Library — Family meal library.** Each meal holds a name, photo, meal slots (breakfast, lunch, dinner), servings, ingredients, steps, prep time and tags such as kid-favorite or quick.
- **AI import — AI recipe extraction and normalization.** Paste a link, share from a social app, or snap a photo of a card. AI extracts title, servings, ingredients and steps into one normalized schema, parses quantities and units, and maps each ingredient to a canonical grocery item.
- **Voting — Weekly family vote for breakfast, lunch and dinner.** A parent opens the week’s ballot from the library. Everyone swipes or taps; most votes win per slot, with parent tie-breaks and vetoes for allergies. A push reminder on voting night builds the ritual.
- **List — Pantry-aware shopping list.** Winning meals are merged into one list with combined quantities and aisle grouping. Parents uncheck what they already have, add staples, and carry staples forward as the pantry memory.
- **Instacart — Instacart Developer Platform handoff.** The list becomes an Instacart shopping-list page link. The parent picks the store, adjusts products and checks out on Instacart; partner affiliate commissions are tracked through Impact.
- **Local grocers — Browserbase + Stagehand cart builder for Cub Foods, Target and Coborns.** A Stagehand agent in a managed Browserbase browser reuses the family’s saved grocer login, matches each item and fills the cart. The parent takes over in an embedded Live View to handle 2FA or captchas, review substitutions, pick a pickup or delivery slot and check out.

Exit signal: families complete the vote and generate a list at least 3 weeks out of 4.

### Phase 2 · Family hub: calendar and Our Stuff

Turn the weekly meal habit into a daily family home base, which raises retention and justifies the subscription.

- **Inbound — Unified family calendar.** Parents connect Google, Outlook and iCloud calendars. A dedicated forwarding address lets school emails, flyers and invites be turned into events by AI for parent approval.
- **Outbound — Push the unified calendar out.** A private iCal feed per family (and per member) that any calendar app can subscribe to, plus write-back to Google and Outlook calendars the parents choose.
- **Meals link — Meals on the calendar.** The winning week’s plan appears on the family calendar, so a late practice night can trigger a quick-meal swap.
- **Our Stuff — Barcode and photo drawer for repeat buys.** Scan a barcode or take a photo of hair gel, shampoo, motor oil or a furnace filter. Store brand, size, UPC, photo, where it is bought and a restock interval. Barcode lookup fills in product name and image where available.
- **Restock — One-tap add to list.** Anyone in the family can flag “we’re out”; the item lands on the next shopping list with its exact product and photo.

Exit signal: more than half of active families open the app on non-voting days.

### Phase 3 · Extended circle: sports, guests and wish lists

Bring grandparents and co-parents in through limited views, widening reach without widening what they can see.

- **Sports — Unified sports calendar in three layers.** Layer 1 polls live iCal/ICS feeds from TeamReach, TeamSideline, GameChanger, TeamSnap and SportsEngine every 15–30 minutes. Layer 2 is an AI intake that parses forwarded emails and screenshots when no feed exists. Layer 3 uses AI to tag each event by kid and sport and powers scoped grandparent guest views.
- **Guests — Scoped guest and grandparent views.** Invite links that show only selected events, for example one child’s games, with no access to meals, lists, addresses beyond venues, or other children.
- **Wish lists — Kids’ wish lists.** Kids add items by link, photo or barcode; parents approve. Lists can be shared with relatives for birthdays and holidays, with a claim feature that hides who claimed what from the child.
- **Deals — Occasion-based deals.** Parent-visible deals tied to wish-list items and restock cycles, never shown inside kid profiles.

Exit signal: guest invites convert into new family sign-ups.

## Grocery ordering approach

| Path | How it works | Who checks out | MVP role |
| --- | --- | --- | --- |
| Instacart list link | Developer Platform API turns the list into an Instacart shopping-list page; shopper picks store and products | Parent, on Instacart | Default order path; affiliate revenue |
| Local grocer agent | Stagehand on Browserbase fills the cart on Cub Foods, Target or Coborns, then hands the session to the parent through Live View in the PWA | Parent, in Live View: 2FA, substitutions, slot, checkout | Pro differentiator; prototype all three grocers before marketing them |
| Full auto-checkout | Agent also places the order and pays | Agent | Not recommended at launch |

The Instacart Developer Platform is built around shareable recipe and shopping-list pages: the shopper selects a store, adds items and checks out on Instacart. It is not a headless checkout API, so the parent always finishes the order there. Partners can apply to Instacart’s affiliate program through Impact to earn commissions on attributed orders.

### Local grocer automation with Browserbase and Stagehand

- **Browserbase — Managed browsers with saved logins.** Runs the headless browsers for each cart fill, with residential proxies and stealth settings to reduce bot blocks. A persistent Context per family and grocer keeps login cookies alive, so weekly runs usually skip signing in again.
- **Live View — Parent handoff inside the PWA.** The Browserbase session is embedded in the PWA, so the parent can solve a 2FA code or captcha, review substitutions, choose a pickup or delivery slot and complete checkout themselves without leaving Famfare.
- **Stagehand — Hybrid scripted and AI automation.** Built on Playwright. Known steps use deterministic selectors; `act()`, `extract()` and `observe()` fall back to AI when a grocer changes its page or an item needs fuzzy matching. Caching repeated actions keeps later runs faster and cheaper.
- **Item cache — Saved product links and SKUs per store.** Repeat items and Our Stuff products are remembered by direct product URL or SKU for each store, so later runs jump straight to the product instead of searching, which cuts session minutes and token use.

| Cart-fill plus parent confirm | Full auto-checkout |
| --- | --- |
| Parent sees substitutions, prices and out-of-stock swaps before paying | Grocer sites change layouts and add bot checks, which break unattended runs |
| No stored payment credentials handled by the agent | Payment and 2FA steps raise fraud and account-lock risk |
| 2FA and one-time codes are handled naturally by the person | A wrong order or charge lands on the family with no review step |
| Lower exposure if a grocer objects to automated sessions | May conflict with grocer terms of use; review before automating |

## Go-to-market

| | |
| --- | --- |
| **Beachhead** | Busy two-parent households with school-age kids (about 5–14) who cook most weeknights and dread the “what’s for dinner” negotiation |
| **Local wedge** | Twin Cities and Upper Midwest families who shop Cub Foods, Coborns or Target pickup, where national delivery coverage and store preference vary |
| **Core promise** | Kids pick the meals, parents skip the arguing and the list-making, and the groceries are ready to order |
| **Positioning line** | The meal planner your whole family votes on |

### Growth loops

- Family voting: every weekly ballot pulls kids and the second parent into the app, and a shared result screen is easy to post or text.
- Invite links: a ballot shared with a co-parent or older child creates a new member without an app store.
- Wish lists (Phase 3): lists shared with grandparents and relatives introduce the product to other households.
- Grandparent sports links (Phase 3): scoped event views give extended family a reason to click through and start their own family.
- Mealime refugees: comparison pages and import help for users displaced by the October 2026 shutdown.

### Launch sequence

1. **Marketing site and waitlist.** Publish the site with the playable vote demo, collect emails, and use referral position to reward sharing.
2. **Founding Families beta.** Invite 25–50 friends-and-family households with Free for Life on core Pro. Run weekly check-ins and measure vote completion, list generation and Week-4 retention.
3. **Local grocer pilot.** Run the Browserbase + Stagehand pilot with the grocers that pass the early prototype, and market only the grocers with solid success rates and a working Live View handoff.
4. **Public PWA launch.** Open sign-up, turn on the free and Pro tiers, and push install from the marketing site with a Home Screen guide.
5. **Expand to the family hub.** Add calendar and Our Stuff once meal retention holds, then open the extended circle.

### Founding Families: Free for Life

- **Who — First 25–50 friends-and-family households.** Hand-picked families who will use the app every week and give candid feedback during the beta.
- **Offer — Free for Life on core Pro.** Covers core Pro features for as long as the family stays, in exchange for feedback and testimonials.
- **Cost cap — 4 local-grocer runs per month.** Browserbase + Stagehand cart fills are capped at 4 per month for Founding Families so free accounts don't run up variable browser and AI costs.
- **Golden Invites — 3 invite codes per Founding Family.** Each code gives a neighbor, team parent or friend, for example, 3 months of free Pro, seeding nearby households that share schools and teams.

### Low-cost visibility engine

- **SEO — Programmatic SEO pages.** Comparison and intent pages on the marketing site such as “Best Mealime alternative”, “family meal voting app”, “auto-fill Cub Foods / Target cart” and “combine TeamReach + TeamSideline calendars”.
- **Tools — Free mini-tools.** Small free utilities on the site, such as a recipe importer, a meal-vote ballot for one week, or a sports calendar combiner, that capture emails and lead into the PWA.
- **Sharing — Product-led “Powered by Famfare” footers.** Shared recipes, kid wish lists and grandparent sports calendar links carry a small branded footer that links back to the site and waitlist.

### TikTok viral playbook

| Format | What the video shows | Why it spreads |
| --- | --- | --- |
| Sunday Night Meal Vote | A recurring series following one family's weekly vote, the tally reveal and the winning dinners | Repeatable ritual viewers come back for; kids' excitement is the hook |
| Sped-up cart fill | A time-lapse of the AI filling a Cub Foods, Target or Coborns cart from the winning plan, ending with the parent's review | Satisfying automation payoff that shows the time saved |
| Building in public | The parent founder sharing progress, family feedback and lessons while building Famfare | Builds trust and a following before launch |
| Relatable chaos | Hooks about household staples nobody can remember (“Our Stuff”) or juggling sports schedules across apps | Broadly relatable pain that reaches beyond meal planning |

1. **Prove 2–3 hooks in 30 days.** Post the formats on the founder account and keep the 2–3 hooks with the best watch time, shares and profile clicks.
2. **Replicate with 10–20 parent micro-creators.** Partner with parent creators who have 5k–50k followers, paying flat fees for user-generated videos or offering 30–40% recurring affiliate revenue share.
3. **Video-reply to top comments.** Answer common questions and objections with short reply videos, which creates more posts from proven interest.
4. **Shareable weekly vote cards.** Generate graphic cards of each week's vote results that families and creators can post or send.
5. **Direct bio funnel.** Send profile visitors to the interactive demo on the marketing site, then to PWA install or the waitlist.

Keep kids' faces, names and profiles out of promotional videos unless a parent has explicitly agreed, and label paid creator posts as sponsored.

### 18–24 month growth pace

*Targets set by Kameron, not forecasts. Family counts, revenue and net figures are goals to track against.*

| Months | Goal | Revenue goal | Main drivers |
| --- | --- | --- | --- |
| 1–3 | 25–50 Founding Families | Free for Life cohort | Friends and family; optimize Week-4 retention |
| 4–6 | 150–400 families | About $1k–$3k MRR | Local schools, youth sports, Midwest parent groups, Golden Invites |
| 7–12 | 1,000–2,000 paying families | About $7k–$15k per month | Mealime-alternative SEO, parent micro-creators, Instacart and Chicory monetization |
| 13–24 | 3,500–5,000 paying families | $250k+ per year net | $9.99/month Pro, Our Stuff, sports calendars, wish lists |

The month 13–24 goal assumes Pro moves to $9.99/month as the family hub features launch. Treat net revenue as after variable costs such as AI, Browserbase runs, creator fees and payment processing.

## Competition and positioning

| Product | What it does well | Where Famfare differs |
| --- | --- | --- |
| FamilyPlate | AI weekly plans with family voting by share link | Family-owned meal library, kid profiles, breakfast and lunch votes, local grocer carts |
| Mealime | Guided meal plans; shut down Oct 21, 2026 | Opportunity to win displaced users with a family-first angle |
| Plan to Eat | Deep planner, recipe clipping, household sharing; $49/yr | Built around whole-family participation, not one planner |
| Paprika | Recipe manager and grocery lists; Premium $14.99/yr | Voting, kid logins and ordering workflow |
| AnyList | Shared grocery lists; Complete $14.99/yr per household | Planning starts from family votes, not a typed list |
| Samsung Food | Free planning and lists; Food+ $59.99/yr adds AI plans and pantry | Family ritual and kid engagement |
| Cozi | Low-cost family calendar and lists; Gold $39/yr, Max $79/yr | Meal-first depth, with calendar added in Phase 2 |
| Skylight, Hearth | Wall displays for family calendars; hardware plus subscription | No hardware; works on phones the family already owns |
| Ollie | AI family assistant over text; $25 or $100/month | Visual, kid-friendly voting at a lower family price |

Most planners serve the parent who plans. Most family hubs serve the calendar. Famfare starts where the family already argues, the dinner table, and earns the right to hold the calendar, household staples and extended-family schedule.

## Monetization and deal engine

| Tier | Price | Includes |
| --- | --- | --- |
| Free | $0 | One family, up to 25 saved meals, a small monthly AI import allowance, weekly voting, shopping list, Instacart list link |
| Family Pro | $7.99/month or $59/year | Unlimited meals and AI imports, pantry memory, local grocer cart builder with 4–6 runs per month included, calendar and Our Stuff as they launch |
| Founding Families | Free for Life on core Pro | First 25–50 friends-and-family households, capped at 4 local-grocer runs per month, each with 3 Golden Invite codes worth 3 months of free Pro |

Prices are proposals, set between low-cost planners (about $15–$60 a year) and family hubs or assistants (about $80–$300 a year). AI imports and especially Browserbase grocer runs have variable cost, driven by browser session minutes, proxy traffic and Stagehand model tokens. Include 4–6 local-grocer runs per month on Family Pro and sell extra run packs, rather than promising unlimited automation. Caching product URLs and SKUs per store, and caching Stagehand actions, lowers the cost of each repeat run; track cost per run and per grocer to confirm the cap protects margin.

### Advertiser and brand revenue

- **Affiliate — Instacart affiliate commissions.** Available to Developer Platform partners through Impact; the earliest non-subscription revenue.
- **Opt-in — Parent-controlled brand offers.** Parents opt in to deals shown only in parent views, matched to categories the household buys.
- **Ingredient — Ingredient-level promos.** A brand offer attached to an ingredient on the shopping list, for example a pasta or sauce brand, with clear sponsored labeling.
- **Restock — Our Stuff restock deals.** Offers timed to a household’s repeat products and restock cycle, such as filters or personal care.
- **Sponsored — Sponsored meal ideas.** Optional brand recipes a parent can add to the family library and ballot; never auto-added.

### Privacy and COPPA guardrails

- Never target, profile or show ads to child profiles; deals appear only in parent accounts.
- Collect the minimum from kids: a display name or avatar and a PIN, no email, location or behavioral advertising identifiers.
- Get verifiable parental consent before collecting personal information from children under 13, as COPPA requires.
- Target brands on household-level purchase categories, not on individual children’s activity, and let parents turn offers off.
- Label every sponsored item, and never sell family or child data to advertisers.

## Tech stack and architecture

```mermaid
flowchart LR
  visitor(["Visitor"]) --> site["Marketing site<br/>Astro · waitlist · demo"]
  site -- install --> pwa["Family PWA<br/>Next.js · offline · Web Push"]
  pwa --> api["Backend<br/>Supabase · Postgres RLS"]
  api --> ai["AI services<br/>Recipe import · sports parsing"]
  api --> worker["Grocer automation<br/>Browserbase · Stagehand · Live View"]
  worker -. Live View .-> pwa
  api --> ext["External APIs<br/>Instacart · calendars · barcodes"]
```

### Surface 1 · Marketing website

| Layer | Recommendation |
| --- | --- |
| Framework | Astro with a few React islands: fast static pages, excellent SEO, islands only where interaction is needed |
| Hosting | Vercel or Cloudflare Pages, with a CDN and preview deploys per change |
| Interactive demo | A playable sample family vote and a before/after recipe import, so visitors feel the core loop before signing up |
| SEO | Landing pages for “family meal planner”, “meal voting app”, “Mealime alternative”, and local pages such as “meal planning with Cub Foods pickup” |
| Conversion | Waitlist form (email only), referral position (“invite 2 families, move up”), and an install guide that deep-links into the PWA |
| Analytics | Privacy-first analytics (for example Plausible or PostHog with consent), funnel from visit to waitlist to install |

### Surface 2 · Family PWA

| Layer | Recommendation |
| --- | --- |
| Frontend | Next.js (React) with TypeScript, Tailwind CSS and a component library; installable manifest and app icons |
| Offline | Service worker via Serwist; cache the current week’s plan, recipes and shopping list, and queue list check-offs offline |
| Notifications | Web Push for voting night, vote results and restock reminders; on iOS/iPadOS this requires the app to be added to the Home Screen |
| Backend and DB | Supabase: Postgres with row-level security keyed by family_id, Auth, Storage for photos, Realtime for live vote tallies and shared lists |
| Family auth | Parents use email magic link, Google or Apple; kids use a parent-created profile with PIN, scoped by role (parent, co-parent, child, guest) |
| AI recipe import | LLM with structured JSON output against a fixed recipe schema; JSON-LD recipe markup first, page text or image OCR as fallback; unit normalization and ingredient matching in code |
| Barcode lookup | Browser BarcodeDetector where supported with a ZXing fallback; UPC lookup via a product database, with the family’s own photo as the source of truth |
| Grocer automation | Queue (for example Inngest or a Postgres queue) starts Browserbase sessions; Stagehand on Playwright fills the cart with deterministic steps plus AI `act()`, `extract()` and `observe()` with action caching |
| Grocer logins | One persistent Browserbase Context per family and grocer keeps login cookies alive across weekly runs; store Context IDs encrypted and delete them when a parent disconnects a grocer |
| Parent handoff | Browserbase Live View embedded in the PWA for 2FA, captchas, substitution review, pickup or delivery slot choice and parent checkout |
| Product cache | Per-store table of product URLs and SKUs for repeat items and Our Stuff, used to skip search on later runs |
| Calendar sync | Google Calendar API, Microsoft Graph, and CalDAV for iCloud with app-specific passwords; outbound iCal feeds generated per family |
| Sports calendar | Scheduled job polls team iCal/ICS feeds every 15–30 minutes; AI intake parses forwarded emails and screenshots; AI tags events by kid and sport and enforces scoped grandparent guest links |
| Payments | Stripe subscriptions on the web; review app-store billing rules before wrapping the PWA for app stores |

### Shared platform decisions

| Layer | Recommendation |
| --- | --- |
| Domains | Marketing site on the root domain, PWA on `app.<domain>`, so each can ship and scale independently |
| Multi-tenancy | Every table carries family_id; row-level security enforces it, and guest links use signed, expiring tokens with explicit scopes |
| AI cost control | Cache normalized recipes, batch imports, cap free-tier AI imports, and log cost per family per feature |
| Observability | Error tracking, Browserbase session recordings for grocer runs (stopped before payment screens), session minutes and tokens per run, and per-grocer success rates |
| Privacy | Separate consent records for brand offers; never use child profile activity for targeting; data export and delete per family |

## Watchouts

- **iOS PWA — Install and push limits on iPhone** *(Plan for it)*. Push notifications work only after the user adds the PWA to the Home Screen, so onboarding needs a clear install guide. Offline storage can be cleared by the browser, so treat local data as a cache.
- **COPPA — Kid logins** *(Legal review)*. Use parent-managed kid profiles, minimal data and parental consent; keep ads and third-party trackers out of kid views.
- **Grocers — Anti-bot checks, 2FA and site changes** *(Prototype first)*. Local grocer sites can block automation, require one-time codes and change layouts; Target is expected to have the stricter bot protection. Browserbase stealth and proxies, Stagehand fallbacks and Live View handoff reduce but do not remove this risk. Prototype a 5-item cart fill on Target, Cub Foods and Coborns before marketing all three, measure per-grocer success, and review each grocer’s terms.
- **Sessions — Saved grocer logins are sensitive** *(Secure)*. Persistent Browserbase Contexts hold live login cookies for family grocery accounts. Encrypt Context references, limit them to parent-initiated runs, and delete them on disconnect or account deletion.
- **Recipes — Imported content rights.** Store imported recipes for the family’s private use, link back to the source, and avoid republishing full recipes publicly.
- **Calendar — iCloud access.** iCloud has no OAuth calendar API for third parties; it uses CalDAV with app-specific passwords, which adds setup friction.
- **Scope — Feature spread.** Calendar, Our Stuff and sports are strong later modules; the MVP should prove the weekly vote-to-list habit first.

## Next steps

1. Clear the chosen name Famfare: run a USPTO trademark search (including the small food brand that uses the name on a menu), and secure the domain and social handles.
2. Apply for Instacart Developer Platform access and test shopping-list page creation with a sample list.
3. Recruit 10 Founding Families for interviews on their current dinner-planning routine.
4. Prototype the vote flow and AI recipe import, then build the marketing site with the waitlist.
5. Prototype a 5-item cart fill with Browserbase + Stagehand on Target, Cub Foods and Coborns, including persistent Contexts and the embedded Live View handoff, before marketing local-grocer ordering.
6. Measure session minutes, tokens and success rate per grocer run, and set the Family Pro run cap (4–6 per month) and extra-run pack price from those numbers.

## Sources

- [Instacart Developer Platform overview](https://docs.instacart.com/developer_platform_api/) — Instacart Docs
- [Create shopping list page](https://docs.instacart.com/developer_platform_api/api/products/create_shopping_list_page) — Instacart Docs
- [Conversion tracking and affiliate payments](https://docs.instacart.com/developer_platform_api/guide/concepts/launch_activities/conversions_and_payments) — Instacart Docs
- [Best meal planning apps for 2026, after Mealime shut down](https://mealscrape.com/blog/best-meal-planning-app-2026/) — MealScrape
- [FamilyPlate: family meal planning with voting](https://www.familyplate.ai/) — FamilyPlate
- [Best family calendar apps in 2026, compared](https://plannie.io/best-family-calendar-apps/) — Plannie
- [Ollie pricing](https://ollie.ai/pricing/) — Ollie
- [Browserbase documentation](https://docs.browserbase.com/) — Browserbase
- [Stagehand documentation](https://docs.stagehand.dev/) — Stagehand
