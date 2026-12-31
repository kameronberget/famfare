import { describe, expect, it } from "vitest";
import { cadenceLabel, normalizeBarcode, productKind, restockLabel, restockState } from "./stuff";
import { parseOpenFacts, parseUpcItemDb } from "./upc-parse";

describe("normalizeBarcode", () => {
  it.each([
    ["036000291452", "036000291452"], // UPC-A
    ["0 36000 29145 2", "036000291452"], // with spaces
    ["4006381333931", "4006381333931"], // EAN-13
    ["96385074", "96385074"], // EAN-8
    ["00036000291452", "00036000291452"], // GTIN-14
  ])("accepts %j", (raw, digits) => {
    expect(normalizeBarcode(raw)).toBe(digits);
  });

  it.each(["036000291453", "12345", "abc", "4006381333932"])("rejects %j (bad length or check digit)", (raw) => {
    expect(normalizeBarcode(raw)).toBeNull();
  });
});

describe("restock", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const bought = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString();

  it("says we're out when someone flagged it", () => {
    const state = restockState({ needed_at: now.toISOString(), last_purchased_at: bought(1), reorder_cadence_days: 90 }, now);
    expect(state.kind).toBe("needed");
    expect(restockLabel(state, now)).toBe("We're out");
  });

  it("is due within a week of the cadence", () => {
    const state = restockState({ needed_at: null, last_purchased_at: bought(85), reorder_cadence_days: 90 }, now);
    expect(state.kind).toBe("due");
    expect(restockLabel(state, now)).toBe("Due this week");
  });

  it("is overdue after the cadence", () => {
    const state = restockState({ needed_at: null, last_purchased_at: bought(100), reorder_cadence_days: 90 }, now);
    expect(restockLabel(state, now)).toBe("Overdue");
  });

  it("is later when there's time", () => {
    const state = restockState({ needed_at: null, last_purchased_at: bought(10), reorder_cadence_days: 90 }, now);
    expect(state.kind).toBe("later");
    expect(restockLabel(state, now)).toBe("Due in 3 months");
  });

  it("has nothing to say without a cadence or a purchase", () => {
    expect(restockState({ needed_at: null, last_purchased_at: null, reorder_cadence_days: 30 }, now).kind).toBe("none");
    expect(cadenceLabel(null)).toBe("When we run out");
    expect(cadenceLabel(90)).toBe("Every 3 months");
  });
});

describe("productKind", () => {
  it.each([
    ["Furnace filter", "filter"],
    ["Motor oil 5W-30", "jug"],
    ["Leo's hair gel", "tube"],
    ["Family shampoo", "bottle"],
    ["Paper towels", "box"],
  ])("draws %j as a %s", (name, kind) => {
    expect(productKind({ name })).toBe(kind);
  });
});

describe("barcode database parsers", () => {
  it("reads Open Food Facts style responses", () => {
    expect(
      parseOpenFacts({
        status: 1,
        product: { product_name: "Daily Shampoo", brands: "Suave,Unilever", categories: "en:Shampoos", quantity: "28 fl oz", image_front_url: "https://img/x.jpg" },
      }),
    ).toEqual({ title: "Daily Shampoo", brand: "Suave", category: "Shampoos", image_url: "https://img/x.jpg", size_or_specs: "28 fl oz" });
    expect(parseOpenFacts({ status: 1, product: { product_name: "Nutella", quantity: "400 g e" } })?.size_or_specs).toBe("400 g");
    expect(parseOpenFacts({ status: 1, product: { product_name: "Tee", quantity: "Large" } })?.size_or_specs).toBe("Large");
    expect(parseOpenFacts({ status: 0 })).toBeNull();
  });

  it("reads UPCitemdb responses", () => {
    expect(
      parseUpcItemDb({
        code: "OK",
        items: [{ title: "Pleated Air Filter 16x25x1", brand: "Filtrete", category: "Home > HVAC > Filters", images: ["http://a", "https://b"], size: "16x25x1" }],
      }),
    ).toEqual({ title: "Pleated Air Filter 16x25x1", brand: "Filtrete", category: "Filters", image_url: "https://b", size_or_specs: "16x25x1" });
    expect(parseUpcItemDb({ code: "OK", items: [] })).toBeNull();
  });
});
