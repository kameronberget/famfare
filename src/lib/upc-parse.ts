// Parsers for the barcode databases. Kept pure so they can be unit-tested;
// fetching and caching live in upc-lookup.ts.

export type ProductFacts = {
  title: string | null;
  brand: string | null;
  category: string | null;
  image_url: string | null;
  size_or_specs: string | null;
};

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function firstListItem(value: unknown): string | null {
  const text = str(value);
  return text ? (text.split(",")[0]?.trim().replace(/^[a-z]{2}:/, "") ?? null) : null;
}

// Open Food Facts and its siblings (Open Beauty Facts, Open Products Facts)
// share one response shape: { status: 1, product: {...} }
export function parseOpenFacts(json: unknown): ProductFacts | null {
  const body = json as { status?: number; product?: Record<string, unknown> } | null;
  if (!body || body.status !== 1 || !body.product) return null;
  const p = body.product;
  const title = str(p.product_name_en) ?? str(p.product_name) ?? str(p.generic_name);
  if (!title) return null;
  return {
    title,
    brand: firstListItem(p.brands),
    category: firstListItem(p.categories),
    image_url: str(p.image_front_url) ?? str(p.image_url),
    // Drop the EU "estimated quantity" mark (℮), often typed as a separate trailing "e"
    size_or_specs: str(p.quantity)?.replace(/\s+(?:℮|e)$/u, "") ?? null,
  };
}

// UPCitemdb: { code: "OK", items: [{ title, brand, category, images, size }] }
export function parseUpcItemDb(json: unknown): ProductFacts | null {
  const body = json as { code?: string; items?: Record<string, unknown>[] } | null;
  const item = body?.code === "OK" ? body.items?.[0] : undefined;
  const title = item ? str(item.title) : null;
  if (!item || !title) return null;
  const images = Array.isArray(item.images) ? item.images.filter((u): u is string => typeof u === "string") : [];
  const category = str(item.category);
  return {
    title,
    brand: str(item.brand),
    category: category ? (category.split(">").at(-1)?.trim() ?? null) : null,
    image_url: images.find((u) => u.startsWith("https://")) ?? null,
    size_or_specs: str(item.size) ?? str(item.dimension),
  };
}
