"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { requireParentMode } from "@/lib/dal";
import { isBrowserbaseConfigured } from "@/lib/grocers/browser";
import { applyGrocerChanges, cancelSignIn, finishSignIn, rememberUsual, runGrocerCart, startSignIn } from "@/lib/grocers/grocer-run";
import { choosePick, pendingChanges, skipPick, type ItemResult } from "@/lib/grocers/results";
import { BROWSER_GROCERS, isBrowserGrocerKey } from "@/lib/grocers/stores";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ConnectState = { error?: string; liveUrl?: string; connected?: boolean } | undefined;

// The store named in the form ("grocer"), if it's one we support
function storeFrom(formData: FormData) {
  const key = formData.get("grocer");
  return isBrowserGrocerKey(key) ? BROWSER_GROCERS[key] : null;
}

// Opens a remote browser at the store for the parent to sign in to their own
// account (Famfare never sees the password)
export async function startGrocerConnect(_prev: ConnectState, formData: FormData): Promise<ConnectState> {
  const ctx = await requireParentMode();
  const store = storeFrom(formData);
  if (!store || !isBrowserbaseConfigured()) return { error: "Store carts aren't set up on this server yet." };
  try {
    return { liveUrl: await startSignIn(store, ctx.family.id, ctx.me.id) };
  } catch (error) {
    console.error("Starting store sign-in failed", store.key, error);
    return { error: `Couldn't open ${store.name}. Try again in a minute.` };
  }
}

export async function finishGrocerConnect(prev: ConnectState, formData: FormData): Promise<ConnectState> {
  const ctx = await requireParentMode();
  const store = storeFrom(formData);
  if (!store) return { error: "That store isn't supported." };
  const result = await finishSignIn(store, ctx.family.id);
  if (result === "connected") {
    refresh();
    return { connected: true };
  }
  if (result === "not_signed_in") return { ...prev, error: "It doesn't look signed in yet. Finish signing in above, then try again." };
  return { error: "That sign-in window closed. Start again." };
}

export async function cancelGrocerConnect(formData: FormData) {
  const ctx = await requireParentMode();
  const store = storeFrom(formData);
  if (store) await cancelSignIn(store, ctx.family.id);
  refresh();
}

// Starts filling the store's cart from the list, in the background
export async function fillGrocerCart(formData: FormData) {
  const ctx = await requireParentMode();
  const store = storeFrom(formData);
  if (!store) return;
  const listId = String(formData.get("listId") ?? "");
  const supabase = await createClient();
  const { data: connection } = await supabase
    .from("grocer_connections")
    .select("id, status")
    .eq("family_id", ctx.family.id)
    .eq("provider", store.key)
    .maybeSingle();
  if (!connection || connection.status !== "connected") return;

  // One run at a time
  const { data: active } = await supabase
    .from("grocery_order_runs")
    .select("id")
    .eq("family_id", ctx.family.id)
    .in("status", ["queued", "running"])
    .gt("queued_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
    .limit(1);
  if (active && active.length > 0) return;

  const { data: run } = await supabase
    .from("grocery_order_runs")
    .insert({
      family_id: ctx.family.id,
      shopping_list_id: listId,
      grocer_connection_id: connection.id,
      requested_by_member_id: ctx.me.id,
    })
    .select("id")
    .single();
  if (!run) return;

  // Takes a few minutes; the list page shows progress as it goes
  after(() => runGrocerCart(run.id));
  refresh();
}

// A parent's pick for an item (from "Needs your pick" or "Change"). Remembered
// as the family's usual right away; reaches the cart with "Update my cart".
async function loadRun(runId: string) {
  const ctx = await requireParentMode();
  const supabase = await createClient();
  // RLS: family members read their own runs
  const { data: run } = await supabase
    .from("grocery_order_runs")
    .select("id, family_id, status, item_results, grocer_connections(provider)")
    .eq("id", runId)
    .eq("family_id", ctx.family.id)
    .maybeSingle();
  const provider = run?.grocer_connections?.provider;
  return run && run.status === "awaiting_parent_checkout" && isBrowserGrocerKey(provider)
    ? { ctx, run, provider, results: run.item_results as ItemResult[] }
    : null;
}

export async function chooseGrocerProduct(formData: FormData) {
  const loaded = await loadRun(String(formData.get("runId") ?? ""));
  if (!loaded) return;
  const itemId = String(formData.get("itemId") ?? "");
  const productId = String(formData.get("productId") ?? "");
  const results = choosePick(loaded.results, itemId, productId);
  const item = results.find((r) => r.itemId === itemId);
  const product = item?.options.find((o) => o.id === productId);
  if (!item || !product) return;

  // Runs are written by the server (service role); the family was checked above
  const admin = createAdminClient();
  await admin.from("grocery_order_runs").update({ item_results: results }).eq("id", loaded.run.id).eq("family_id", loaded.ctx.family.id);
  await rememberUsual(admin, loaded.ctx.family.id, loaded.provider, item.cacheKey, product);
  refresh();
}

export async function skipGrocerItem(formData: FormData) {
  const loaded = await loadRun(String(formData.get("runId") ?? ""));
  if (!loaded) return;
  await createAdminClient()
    .from("grocery_order_runs")
    .update({ item_results: skipPick(loaded.results, String(formData.get("itemId") ?? "")) })
    .eq("id", loaded.run.id)
    .eq("family_id", loaded.ctx.family.id);
  refresh();
}

// Puts the parent's picks and changes into the store's cart, in the background
export async function applyGrocerCartChanges(formData: FormData) {
  const loaded = await loadRun(String(formData.get("runId") ?? ""));
  if (!loaded || pendingChanges(loaded.results).length === 0) return;
  await createAdminClient()
    .from("grocery_order_runs")
    .update({ status: "running", error_message: null })
    .eq("id", loaded.run.id)
    .eq("family_id", loaded.ctx.family.id);
  after(() => applyGrocerChanges(loaded.run.id));
  refresh();
}
