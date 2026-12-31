import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseOpenFacts, parseUpcItemDb, type ProductFacts } from "./upc-parse";

type Source = "open_food_facts" | "open_beauty_facts" | "open_products_facts" | "upcitemdb";

export type LookupResult = ({ found: true; source: Source } & ProductFacts) | { found: false };

const FOUND_TTL_DAYS = 90;
const MISS_TTL_DAYS = 7;
// Open Food Facts asks apps to identify themselves
const USER_AGENT = "Famfare/1.0 (family meal planner; push@famfare.local)";

const PROVIDERS: { source: Source; url: (upc: string) => string; parse: (json: unknown) => ProductFacts | null }[] = [
  { source: "open_food_facts", url: (u) => `https://world.openfoodfacts.org/api/v2/product/${u}.json`, parse: parseOpenFacts },
  { source: "open_beauty_facts", url: (u) => `https://world.openbeautyfacts.org/api/v2/product/${u}.json`, parse: parseOpenFacts },
  { source: "open_products_facts", url: (u) => `https://world.openproductsfacts.org/api/v2/product/${u}.json`, parse: parseOpenFacts },
  // Free trial tier: ~100 lookups a day, no key. Swap for a paid key in production.
  { source: "upcitemdb", url: (u) => `https://api.upcitemdb.com/prod/trial/lookup?upc=${u}`, parse: parseUpcItemDb },
];

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

// Look a barcode up once for everyone: the global cache answers repeats, and
// misses are remembered for a week so a rare product isn't re-queried constantly.
export async function lookupBarcode(upc: string): Promise<LookupResult> {
  const admin = createAdminClient();
  const { data: cached } = await admin.from("upc_catalog_cache").select("*").eq("upc", upc).maybeSingle();
  if (cached) {
    const ageDays = (Date.now() - new Date(cached.fetched_at).getTime()) / 86_400_000;
    if (ageDays < (cached.found ? FOUND_TTL_DAYS : MISS_TTL_DAYS)) {
      return cached.found && cached.source !== "none"
        ? {
            found: true,
            source: cached.source as Source,
            title: cached.title,
            brand: cached.brand,
            category: cached.category,
            image_url: cached.image_url,
            size_or_specs: cached.size_or_specs,
          }
        : { found: false };
    }
  }

  for (const provider of PROVIDERS) {
    const json = await fetchJson(provider.url(upc));
    const facts = json ? provider.parse(json) : null;
    if (facts) {
      await admin.from("upc_catalog_cache").upsert({
        upc,
        found: true,
        source: provider.source,
        ...facts,
        raw_lookup_json: json as never,
        fetched_at: new Date().toISOString(),
      });
      return { found: true, source: provider.source, ...facts };
    }
  }

  await admin.from("upc_catalog_cache").upsert({
    upc,
    found: false,
    source: "none",
    title: null,
    brand: null,
    category: null,
    image_url: null,
    size_or_specs: null,
    raw_lookup_json: null,
    fetched_at: new Date().toISOString(),
  });
  return { found: false };
}
