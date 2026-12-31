// Parsers for what the browser reads off storefront-platform stores (Coborn's,
// Cub; see stores.ts). Pure, for testing; the page scripts live in storefront.ts.

// base: the store's address, e.g. https://www.cub.com/store/cub
export function storefrontSearchUrl(base: string, query: string) {
  return `${base}/s?k=${encodeURIComponent(query.trim()).replace(/%20/g, "+")}`;
}

export type StoreProduct = {
  // Coborn's product id, from /products/<id>-<slug>
  id: string;
  name: string;
  size: string | null;
  priceCents: number | null;
  url: string;
  imageUrl: string | null;
};

// "/store/coborns-marketplace/products/18655792-food-club-eggs" -> "18655792"
export function productIdFromHref(href: string) {
  return href.match(/\/products\/(\d+)/)?.[1] ?? null;
}

// A product card's text, e.g.
// "Best seller Current price: $1.99 $199 Food Club White Large Eggs 12 ct • 2 sizes Many in stock Add"
export function parseCardText(name: string, text: string): { priceCents: number | null; size: string | null } {
  const price = text.match(/Current price:\s*\$(\d+(?:\.\d{2})?)/i) ?? text.match(/\$(\d+\.\d{2})/);
  // The size follows the product name, up to "•" or the stock line
  const afterName = text.includes(name) ? text.slice(text.indexOf(name) + name.length) : "";
  const size = afterName
    .split(/•|Many in stock|In stock|Out of stock|Low stock|Add\b/i)[0]
    ?.replace(/\s+/g, " ")
    .trim();
  return {
    priceCents: price ? Math.round(Number(price[1]) * 100) : null,
    size: size && size.length <= 40 ? size : null,
  };
}

// "Increment quantity of Banana, Quantity: 2 banana" -> 2
export function quantityFromLabel(label: string | null | undefined) {
  const n = label?.match(/quantity:\s*(\d+)/i)?.[1];
  return n === undefined ? null : Number(n);
}

export function formatCents(cents: number | null) {
  return cents === null ? null : `$${(cents / 100).toFixed(2)}`;
}
