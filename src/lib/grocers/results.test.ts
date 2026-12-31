import { describe, expect, it } from "vitest";
import type { StoreProduct } from "./storefront-parse";
import { choosePick, itemKey, pendingChanges, rankOptions, skipPick, type ItemResult } from "./results";

const product = (id: string, name: string): StoreProduct => ({ id, name, size: "1 gal", priceCents: 449, url: `https://x/${id}`, imageUrl: null });
const kemps = product("1", "Kemps Whole Milk");
const store = product("2", "Food Club Whole Milk");
const organic = product("3", "Organic Valley Whole Milk");

const base = (overrides: Partial<ItemResult> = {}): ItemResult => ({
  itemId: "milk",
  want: "1 gal whole milk",
  query: "whole milk",
  cacheKey: { canonicalId: null, itemKey: "whole milk" },
  status: "added",
  product: store,
  quantity: 2,
  note: null,
  options: [store, kemps, organic],
  pending: null,
  ...overrides,
});

describe("itemKey", () => {
  it("normalizes names and keys Our Stuff items by id", () => {
    expect(itemKey({ display_name: "  Kemps   Milk ", household_item_id: null })).toBe("kemps milk");
    expect(itemKey({ display_name: "Furnace filter", household_item_id: "h1" })).toBe("household:h1");
  });
});

describe("rankOptions", () => {
  it("puts the chosen product first and caps the list", () => {
    const many = Array.from({ length: 9 }, (_, i) => product(String(i), `P${i}`));
    const ranked = rankOptions(many, "4");
    expect(ranked[0].id).toBe("4");
    expect(ranked).toHaveLength(6);
    expect(new Set(ranked.map((p) => p.id)).size).toBe(6);
  });
});

describe("picks", () => {
  it("queues a change to a different product, keeping the quantity", () => {
    const [r] = choosePick([base()], "milk", kemps.id);
    expect(r.pending).toEqual({ productId: kemps.id, quantity: 2 });
    expect(pendingChanges([r])).toHaveLength(1);
  });

  it("clears the change when the parent picks what's already in the cart", () => {
    const [r] = choosePick(choosePick([base()], "milk", kemps.id), "milk", store.id);
    expect(r.pending).toBeNull();
  });

  it("queues a pick for an item that needed one, with at least 1", () => {
    const [r] = choosePick([base({ status: "needs_pick", quantity: 0 })], "milk", organic.id);
    expect(r.pending).toEqual({ productId: organic.id, quantity: 1 });
  });

  it("ignores products that weren't offered", () => {
    expect(choosePick([base()], "milk", "999")[0].pending).toBeNull();
  });

  it("skips an item", () => {
    expect(skipPick([base({ status: "needs_pick" })], "milk")[0]).toMatchObject({ status: "not_found", note: "Skipped", pending: null });
  });
});
