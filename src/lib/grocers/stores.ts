// Stores that run on the same online storefront platform (product cards with
// "Add 1 ct <name>" buttons, /store/<slug>/s?k=<query> search). They share
// the page scripts in storefront.ts; each only needs its address here.

export type BrowserGrocerKey = "coborns" | "cub_foods";

export type BrowserGrocer = {
  key: BrowserGrocerKey;
  name: string;
  // e.g. https://shop.coborns.com/store/coborns-marketplace
  base: string;
};

export const BROWSER_GROCERS: Record<BrowserGrocerKey, BrowserGrocer> = {
  coborns: { key: "coborns", name: "Coborn's", base: "https://shop.coborns.com/store/coborns-marketplace" },
  cub_foods: { key: "cub_foods", name: "Cub", base: "https://www.cub.com/store/cub" },
};

export function isBrowserGrocerKey(value: unknown): value is BrowserGrocerKey {
  return typeof value === "string" && Object.hasOwn(BROWSER_GROCERS, value);
}

export function storefrontUrl(store: BrowserGrocer) {
  return `${store.base}/storefront`;
}
