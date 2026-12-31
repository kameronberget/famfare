-- Local grocer cart filling (Browserbase + Stagehand), starting with Coborn's.
-- Addition to docs/DATABASE.md.
--
-- grocer_connections.browserbase_context_ref holds the Browserbase Context ID
-- directly (not a Vault reference): it's a saved browser profile that only
-- works with this project's Browserbase API key, which never leaves the server.

-- The live sign-in session while a parent is logging in to the grocer
alter table public.grocer_connections add column pending_session_id text;

-- What happened to each list item: the product chosen, quantity, price, or why not
alter table public.grocery_order_runs add column item_results jsonb not null default '[]'::jsonb;
