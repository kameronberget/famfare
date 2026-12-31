// What a cart run recorded for each list item, and the pure steps a parent's
// picks go through. Shared by the server (runs) and the list page (UI).

import type { StoreProduct } from "./storefront-parse";

export type ItemResult = {
  itemId: string;
  want: string;
  // What was searched for, and where the family's "usual" pick is remembered
  query: string;
  cacheKey: { canonicalId: string | null; itemKey: string };
  status: "pending" | "added" | "needs_pick" | "not_found" | "failed";
  // Added: what's in the cart. Needs pick: the best guess (not in the cart).
  product: StoreProduct | null;
  quantity: number;
  note: string | null;
  // The store's options for this item, best guess first
  options: StoreProduct[];
  // A parent's pick waiting to be applied to the cart
  pending: { productId: string; quantity: number } | null;
};

const MAX_OPTIONS = 6;

// "Kemps  Milk" -> "kemps milk"; Our Stuff items by id, since their names are edited
export function itemKey(item: { display_name: string; household_item_id: string | null }) {
  return item.household_item_id ? `household:${item.household_item_id}` : item.display_name.trim().toLowerCase().replace(/\s+/g, " ");
}

// The options to offer, with the chosen product first
export function rankOptions(candidates: StoreProduct[], chosenId: string | null) {
  const chosen = candidates.find((c) => c.id === chosenId);
  return [...(chosen ? [chosen] : []), ...candidates.filter((c) => c.id !== chosenId)].slice(0, MAX_OPTIONS);
}

// A parent picks an option: queue it (unless it's already what's in the cart)
export function choosePick(results: ItemResult[], itemId: string, productId: string): ItemResult[] {
  return results.map((r) => {
    if (r.itemId !== itemId || !r.options.some((o) => o.id === productId)) return r;
    const alreadyInCart = r.status === "added" && r.product?.id === productId;
    return { ...r, pending: alreadyInCart ? null : { productId, quantity: Math.max(1, r.quantity) } };
  });
}

// A parent decides not to buy an item that needed a pick
export function skipPick(results: ItemResult[], itemId: string): ItemResult[] {
  return results.map((r) => (r.itemId === itemId ? { ...r, status: "not_found", pending: null, note: "Skipped" } : r));
}

export function pendingChanges(results: ItemResult[]) {
  return results.filter((r) => r.pending !== null);
}
