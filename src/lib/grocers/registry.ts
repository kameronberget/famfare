import "server-only";
import { isInstacartConfigured } from "@/lib/instacart";
import { isBrowserbaseConfigured } from "./browser";
import { BROWSER_GROCERS, type BrowserGrocerKey } from "./stores";

// The stores a family can shop with. A store is offered only when this server
// is set up for it; each family picks which ones show on their shopping list
// (families.settings.grocers). Add new store plug-ins here.

export type GrocerKey = "instacart" | BrowserGrocerKey;

export type Grocer = { key: GrocerKey; name: string; detail: string };

const GROCERS: (Grocer & { available: () => boolean })[] = [
  {
    key: "instacart",
    name: "Instacart",
    detail: "Send the list to Instacart and pick any store there.",
    available: isInstacartConfigured,
  },
  // Stores Famfare fills a cart at (see stores.ts)
  ...Object.values(BROWSER_GROCERS).map((store) => ({
    key: store.key,
    name: store.name,
    detail: `Famfare fills your ${store.name} cart; you check out with ${store.name}.`,
    available: isBrowserbaseConfigured,
  })),
];

export function availableGrocers(): Grocer[] {
  return GROCERS.filter((g) => g.available()).map(({ key, name, detail }) => ({ key, name, detail }));
}

export function isGrocerKey(value: unknown): value is GrocerKey {
  return GROCERS.some((g) => g.key === value);
}

// The family's choice, limited to what's available. Families that haven't
// chosen yet get every available store.
export function chosenGrocers(settings: unknown): GrocerKey[] {
  const available = availableGrocers().map((g) => g.key);
  const saved = (settings as { grocers?: unknown } | null)?.grocers;
  if (!Array.isArray(saved)) return available;
  return available.filter((key) => saved.includes(key));
}
