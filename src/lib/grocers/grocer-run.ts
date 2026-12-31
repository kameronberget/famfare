import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatAmount } from "@/lib/shopping";
import { attachBrowser, createContext, liveViewUrl, openBrowser, releaseBrowser } from "./browser";
import { addToCart, isSignedIn, removeFromCart, searchProducts } from "./storefront";
import { BROWSER_GROCERS, isBrowserGrocerKey, type BrowserGrocer, type BrowserGrocerKey } from "./stores";
import type { StoreProduct } from "./storefront-parse";
import { matchProducts, type MatchRequest } from "./match";
import { itemKey, rankOptions, type ItemResult } from "./results";

export type { ItemResult };

// Storefront-platform stores (Coborn's, Cub): connect a family's account once
// (the parent signs in through Live View; Browserbase keeps the profile), then
// fill its cart from a shopping list.

// ---------------------------------------------------------------------------
// Connecting
// ---------------------------------------------------------------------------

// Opens a browser on the family's profile for the store, for a parent to sign in.
// Returns the Live View URL to show them.
export async function startSignIn(store: BrowserGrocer, familyId: string, memberId: string) {
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("grocer_connections")
    .select("id, browserbase_context_ref, pending_session_id")
    .eq("family_id", familyId)
    .eq("provider", store.key)
    .maybeSingle();
  if (existing?.pending_session_id) await releaseBrowser(existing.pending_session_id);

  const contextId = existing?.browserbase_context_ref ?? (await createContext());
  // Stays up for the parent after we disconnect; 15 minutes to sign in
  const { stagehand, page, sessionId } = await openBrowser(contextId, { keepAlive: true, timeoutSeconds: 900 });
  try {
    await isSignedIn(page, store); // lands on the storefront and clears the shopping-method dialog
  } finally {
    await stagehand.close().catch(() => {});
  }

  await admin.from("grocer_connections").upsert(
    {
      family_id: familyId,
      provider: store.key,
      connection_method: "browser_agent",
      browserbase_context_ref: contextId,
      pending_session_id: sessionId,
      status: existing ? "needs_reauth" : "disconnected",
      connected_by_member_id: memberId,
    },
    { onConflict: "family_id,provider" },
  );
  return liveViewUrl(sessionId);
}

// After the parent says they're signed in: check, then close the browser so the
// sign-in is saved to the profile
export async function finishSignIn(store: BrowserGrocer, familyId: string): Promise<"connected" | "not_signed_in" | "expired"> {
  const admin = createAdminClient();
  const { data: connection } = await admin
    .from("grocer_connections")
    .select("id, pending_session_id")
    .eq("family_id", familyId)
    .eq("provider", store.key)
    .maybeSingle();
  if (!connection?.pending_session_id) return "expired";

  let signedIn = false;
  try {
    const { stagehand, page } = await attachBrowser(connection.pending_session_id);
    try {
      signedIn = await isSignedIn(page, store);
    } finally {
      await stagehand.close().catch(() => {});
    }
  } catch {
    // The session ended (timed out or closed)
    await admin.from("grocer_connections").update({ pending_session_id: null }).eq("id", connection.id);
    return "expired";
  }
  if (!signedIn) return "not_signed_in";

  await releaseBrowser(connection.pending_session_id);
  await admin
    .from("grocer_connections")
    .update({ status: "connected", pending_session_id: null, last_used_at: new Date().toISOString() })
    .eq("id", connection.id);
  return "connected";
}

export async function cancelSignIn(store: BrowserGrocer, familyId: string) {
  const admin = createAdminClient();
  const { data: connection } = await admin
    .from("grocer_connections")
    .select("id, pending_session_id")
    .eq("family_id", familyId)
    .eq("provider", store.key)
    .maybeSingle();
  if (!connection?.pending_session_id) return;
  await releaseBrowser(connection.pending_session_id);
  await admin.from("grocer_connections").update({ pending_session_id: null }).eq("id", connection.id);
}

// ---------------------------------------------------------------------------
// Filling the cart
// ---------------------------------------------------------------------------

type Admin = ReturnType<typeof createAdminClient>;

function wantText(item: { display_name: string; quantity: number | null; unit: string | null; notes: string | null }) {
  const amount = formatAmount(item.quantity, item.unit);
  return [amount, item.display_name, item.notes ? `(${item.notes})` : ""].filter(Boolean).join(" ");
}

// Remembers a product as the family's usual for this item, so later runs pick it
export async function rememberUsual(
  admin: Admin,
  familyId: string,
  provider: BrowserGrocerKey,
  key: ItemResult["cacheKey"],
  product: StoreProduct,
) {
  const row = {
    family_id: familyId,
    provider,
    product_name: product.name,
    product_url: product.url,
    sku: product.id,
    package_size: product.size,
    last_price_cents: product.priceCents,
    last_verified_at: new Date().toISOString(),
  };
  // Keyed by canonical ingredient when there is one, otherwise by the item's name
  if (key.canonicalId) {
    await admin
      .from("store_product_cache")
      .upsert({ ...row, canonical_ingredient_id: key.canonicalId }, { onConflict: "family_id,provider,canonical_ingredient_id" });
  } else {
    await admin.from("store_product_cache").upsert({ ...row, item_key: key.itemKey }, { onConflict: "family_id,provider,item_key" });
  }
}

const minutesSince = (started: number) => Math.round(((Date.now() - started) / 60000) * 100) / 100;

function storeFor(provider: string | undefined) {
  return isBrowserGrocerKey(provider) ? BROWSER_GROCERS[provider] : null;
}

export async function runGrocerCart(runId: string) {
  const admin = createAdminClient();
  const started = Date.now();
  const { data: run } = await admin
    .from("grocery_order_runs")
    .select(
      "id, family_id, shopping_list_id, grocer_connection_id, status, grocer_connections(provider, browserbase_context_ref, status), families(settings)",
    )
    .eq("id", runId)
    .maybeSingle();
  if (!run || run.status !== "queued") return;
  const familyId = run.family_id;
  const contextId = run.grocer_connections?.browserbase_context_ref;
  const preferences = (run.families?.settings as { shopping_preferences?: string } | null)?.shopping_preferences ?? null;

  const fail = async (message: string, extra: Record<string, unknown> = {}) => {
    await admin
      .from("grocery_order_runs")
      .update({ status: "failed", error_message: message, finished_at: new Date().toISOString(), ...extra })
      .eq("id", runId);
  };
  const store = storeFor(run.grocer_connections?.provider);
  if (!store) return fail("That store isn't supported.");
  if (!contextId || run.grocer_connections?.status !== "connected") return fail(`Connect your ${store.name} account first.`);

  // Service role bypasses RLS: everything below is filtered by this run's family
  const { data: items } = await admin
    .from("shopping_list_items")
    .select("id, display_name, quantity, unit, notes, canonical_ingredient_id, household_item_id")
    .eq("family_id", familyId)
    .eq("shopping_list_id", run.shopping_list_id)
    .eq("already_have", false)
    .eq("is_checked", false)
    .order("category")
    .order("display_name");
  const toBuy = (items ?? []).map((i) => ({ ...i, quantity: i.quantity === null ? null : Number(i.quantity) }));
  const results: ItemResult[] = toBuy.map((i) => ({
    itemId: i.id,
    want: wantText(i),
    query: i.display_name,
    cacheKey: { canonicalId: i.canonical_ingredient_id, itemKey: itemKey(i) },
    status: "pending",
    product: null,
    quantity: 0,
    note: null,
    options: [],
    pending: null,
  }));
  const save = (extra: Record<string, unknown> = {}) =>
    admin
      .from("grocery_order_runs")
      .update({ item_results: results, items_added: results.filter((r) => r.status === "added").length, ...extra })
      .eq("id", runId);

  let session: Awaited<ReturnType<typeof openBrowser>> | null = null;
  let tokens = 0;
  try {
    session = await openBrowser(contextId, { timeoutSeconds: 1800 });
    await save({
      status: "running",
      started_at: new Date().toISOString(),
      items_total: toBuy.length,
      browserbase_session_id: session.sessionId,
      live_view_url: await liveViewUrl(session.sessionId).catch(() => null),
    });

    if (!(await isSignedIn(session.page, store))) {
      await admin.from("grocer_connections").update({ status: "needs_reauth" }).eq("id", run.grocer_connection_id!);
      return await fail(`${store.name} signed you out. Connect your account again.`);
    }

    // 1. Search each item (plain code, no AI)
    const { data: cached } = await admin
      .from("store_product_cache")
      .select("canonical_ingredient_id, item_key, sku")
      .eq("family_id", familyId)
      .eq("provider", store.key);
    const usualFor = (key: ItemResult["cacheKey"]) =>
      (cached ?? []).find((c) => (key.canonicalId ? c.canonical_ingredient_id === key.canonicalId : c.item_key === key.itemKey))?.sku ?? null;
    const candidates = new Map<string, StoreProduct[]>();
    for (const item of toBuy) {
      candidates.set(item.id, await searchProducts(session.page, store, item.display_name).catch(() => []));
    }

    // 2. One AI call picks a product and quantity for every item, and says when it isn't sure
    const requests: MatchRequest[] = results.map((r, i) => {
      const options = candidates.get(r.itemId) ?? [];
      const usual = usualFor(r.cacheKey);
      return { key: String(i), want: r.want, usualProductId: options.some((o) => o.id === usual) ? usual : null, candidates: options };
    });
    const { matches, tokens: used } = await matchProducts(requests, { preferences });
    tokens += used;

    // 3. Add the sure picks (plain code; Stagehand only if a button can't be found).
    //    Unsure ones wait for a parent's pick.
    for (const [i, r] of results.entries()) {
      const match = matches.get(String(i));
      const options = candidates.get(r.itemId) ?? [];
      const product = match?.productId ? (options.find((c) => c.id === match.productId) ?? null) : null;
      results[i] = { ...r, options: rankOptions(options, product?.id ?? null) };
      if (!product || !match) {
        results[i] = {
          ...results[i],
          status: options.length > 0 ? "needs_pick" : "not_found",
          note: match?.reason ?? (options.length > 0 ? "Pick one" : `No results at ${store.name}`),
        };
        await save();
        continue;
      }
      if (!match.sure) {
        results[i] = { ...results[i], status: "needs_pick", product, quantity: match.quantity, note: match.reason };
        await save();
        continue;
      }
      try {
        await searchProducts(session.page, store, r.query);
        const added = await addToCart(session.page, session.stagehand, product, match.quantity);
        results[i] = {
          ...results[i],
          status: added > 0 ? "added" : "failed",
          product,
          quantity: added,
          note: added > 0 ? (added < match.quantity ? `Added ${added} of ${match.quantity}` : match.reason) : "Couldn't add it",
        };
        if (added > 0) await rememberUsual(admin, familyId, store.key, r.cacheKey, product);
      } catch (error) {
        results[i] = { ...results[i], status: "failed", note: String(error).slice(0, 120) };
      }
      await save();
    }

    await save({
      status: "awaiting_parent_checkout",
      finished_at: new Date().toISOString(),
      browser_minutes: minutesSince(started),
      llm_tokens_used: tokens,
    });
    await admin.from("grocer_connections").update({ last_used_at: new Date().toISOString() }).eq("id", run.grocer_connection_id!);
  } catch (error) {
    console.error("Grocer run failed", runId, error);
    await fail("Something went wrong filling the cart. Try again.", {
      item_results: results,
      browser_minutes: minutesSince(started),
      llm_tokens_used: tokens,
    });
  } finally {
    if (session) {
      await session.stagehand.close().catch(() => {});
      await releaseBrowser(session.sessionId);
    }
  }
}

// Applies parents' picks and changes from a finished run: takes out the old
// product (for a change) and adds the chosen one
export async function applyGrocerChanges(runId: string) {
  const admin = createAdminClient();
  const started = Date.now();
  const { data: run } = await admin
    .from("grocery_order_runs")
    .select("id, family_id, status, item_results, browser_minutes, grocer_connections(provider, browserbase_context_ref, status)")
    .eq("id", runId)
    .maybeSingle();
  if (!run || run.status !== "running") return;
  const results = run.item_results as ItemResult[];
  const contextId = run.grocer_connections?.browserbase_context_ref;
  const finish = (extra: Record<string, unknown> = {}) =>
    admin
      .from("grocery_order_runs")
      .update({
        status: "awaiting_parent_checkout",
        item_results: results,
        items_added: results.filter((r) => r.status === "added").length,
        browser_minutes: Number(run.browser_minutes ?? 0) + minutesSince(started),
        ...extra,
      })
      .eq("id", runId);
  const store = storeFor(run.grocer_connections?.provider);
  if (!store) return finish({ error_message: "That store isn't supported." });
  if (!contextId || run.grocer_connections?.status !== "connected") return finish({ error_message: `Connect your ${store.name} account first.` });

  let session: Awaited<ReturnType<typeof openBrowser>> | null = null;
  try {
    session = await openBrowser(contextId, { timeoutSeconds: 900 });
    if (!(await isSignedIn(session.page, store))) {
      return await finish({ error_message: `${store.name} signed you out. Connect your account again.` });
    }

    for (const [i, r] of results.entries()) {
      if (!r.pending) continue;
      const chosen = r.options.find((o) => o.id === r.pending!.productId);
      if (!chosen) {
        results[i] = { ...r, pending: null };
        continue;
      }
      try {
        await searchProducts(session.page, store, r.query);
        // A change: take the old pick out first
        if (r.status === "added" && r.product && r.product.id !== chosen.id) await removeFromCart(session.page, r.product);
        const added = await addToCart(session.page, session.stagehand, chosen, r.pending.quantity);
        results[i] = {
          ...r,
          status: added > 0 ? "added" : "failed",
          product: chosen,
          quantity: added,
          note: added > 0 ? "Your pick" : "Couldn't add it",
          pending: null,
        };
      } catch (error) {
        results[i] = { ...r, status: "failed", note: String(error).slice(0, 120), pending: null };
      }
      await admin.from("grocery_order_runs").update({ item_results: results }).eq("id", runId);
    }
    await finish({ error_message: null });
  } catch (error) {
    console.error("Applying grocer changes failed", runId, error);
    await finish({ error_message: "Some changes didn't make it to your cart. Try again." });
  } finally {
    if (session) {
      await session.stagehand.close().catch(() => {});
      await releaseBrowser(session.sessionId);
    }
  }
}
