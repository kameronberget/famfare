import { describe, expect, it } from "vitest";
import {
  storefrontSearchUrl,
  formatCents,
  parseCardText,
  productIdFromHref,
  quantityFromLabel,
} from "./storefront-parse";

describe("storefront page parsing", () => {
  it("builds search URLs for a store", () => {
    expect(storefrontSearchUrl("https://www.cub.com/store/cub", " large eggs ")).toBe("https://www.cub.com/store/cub/s?k=large+eggs");
    expect(storefrontSearchUrl("https://shop.coborns.com/store/coborns-marketplace", "half & half")).toBe(
      "https://shop.coborns.com/store/coborns-marketplace/s?k=half+%26+half",
    );
  });

  it("reads product ids from links", () => {
    expect(productIdFromHref("/store/coborns-marketplace/products/18655792-food-club-eggs-white-large-12-ea")).toBe("18655792");
    expect(productIdFromHref("/store/coborns-marketplace/s?k=eggs")).toBeNull();
  });

  it("reads price and size from a product card", () => {
    expect(
      parseCardText(
        "Food Club White Large Eggs",
        "Best seller Current price: $1.99 $199 Food Club White Large Eggs 12 ct • 2 sizes Many in stock Add",
      ),
    ).toEqual({ priceCents: 199, size: "12 ct" });
    expect(parseCardText("Banana", "Current price: $0.29 $029 Banana 1 banana Many in stock Add")).toEqual({
      priceCents: 29,
      size: "1 banana",
    });
    expect(parseCardText("Mystery", "Mystery Add")).toEqual({ priceCents: null, size: null });
  });

  it("reads a card's quantity", () => {
    expect(quantityFromLabel("Increment quantity of Banana, Quantity: 2 banana")).toBe(2);
  });

  it("formats prices", () => {
    expect(formatCents(199)).toBe("$1.99");
    expect(formatCents(null)).toBeNull();
  });
});
