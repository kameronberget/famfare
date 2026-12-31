import "server-only";
import type { Stagehand } from "@browserbasehq/stagehand";
import type { BrowserPage } from "./browser";
import { storefrontUrl, type BrowserGrocer } from "./stores";
import {
  parseCardText,
  productIdFromHref,
  quantityFromLabel,
  storefrontSearchUrl,
  type StoreProduct,
} from "./storefront-parse";

// Storefront-platform stores (Coborn's, Cub), driven with plain code: product cards are
// div[role=group][aria-label=<name>] with a /products/<id> link and an
// "Add 1 ct <name>" button; once added, the card shows "Increment quantity
// of <name>, Quantity: N". The functions passed to page.evaluate run in the
// browser, so they can't use anything from this file.

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Polls the page until check() returns something truthy, or gives up
async function waitFor<T>(page: BrowserPage, check: () => T, timeoutMs = 10_000): Promise<T | null> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = await page.evaluate(check).catch(() => null);
    if (value) return value as T;
    await wait(400);
  }
  return null;
}

// "How would you like to shop?" appears on a first visit: choose Pickup and confirm
export async function dismissShopDialog(page: BrowserPage) {
  const clicked = await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].find((d) => /how would you like to shop/i.test(d.textContent ?? ""));
    if (!dialog) return false;
    const buttons = [...dialog.querySelectorAll("button")];
    buttons.find((b) => /^pickup/i.test(b.textContent?.trim() ?? ""))?.click();
    return true;
  });
  if (!clicked) return;
  await wait(500);
  await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].find((d) => /how would you like to shop/i.test(d.textContent ?? ""));
    [...(dialog?.querySelectorAll("button") ?? [])].find((b) => /^confirm$/i.test(b.textContent?.trim() ?? ""))?.click();
  });
  await wait(1500);
}

// Signed in when the header no longer offers "Sign In / Register"
export async function isSignedIn(page: BrowserPage, store: BrowserGrocer) {
  if (!page.url().startsWith(storefrontUrl(store))) await page.goto(storefrontUrl(store));
  await waitFor(page, () => document.querySelector("header") !== null, 15_000);
  await dismissShopDialog(page);
  return page.evaluate(() => {
    const header = document.querySelector("header") ?? document.body;
    return ![...header.querySelectorAll("a, button")].some((e) => /^sign in/i.test(e.textContent?.trim() ?? ""));
  });
}

// The top search results for a query
export async function searchProducts(page: BrowserPage, store: BrowserGrocer, query: string, limit = 8): Promise<StoreProduct[]> {
  await page.goto(storefrontSearchUrl(store.base, query));
  const settled = () =>
    document.querySelector('div[role="group"][aria-label] a[href*="/products/"]') !== null ||
    /no results|couldn.t find/i.test(document.body.innerText);
  // On a first visit the shopping-method dialog comes up before any results
  await waitFor(
    page,
    () =>
      [...document.querySelectorAll('[role="dialog"]')].some((d) => /how would you like to shop/i.test(d.textContent ?? "")) ||
      document.querySelector('div[role="group"][aria-label] a[href*="/products/"]') !== null ||
      /no results|couldn.t find/i.test(document.body.innerText),
    12_000,
  );
  await dismissShopDialog(page);
  await waitFor(page, settled, 10_000);
  const cards = await page.evaluate((max: number) => {
    return [...document.querySelectorAll('div[role="group"][aria-label]')]
      .map((card) => {
        const link = card.querySelector('a[href*="/products/"]');
        const img = card.querySelector("img");
        return link
          ? {
              name: card.getAttribute("aria-label") ?? "",
              href: link.getAttribute("href") ?? "",
              text: (card as HTMLElement).innerText.replace(/\s+/g, " "),
              image: img?.currentSrc || img?.getAttribute("src") || null,
            }
          : null;
      })
      .filter((c) => c !== null)
      .slice(0, max);
  }, limit);

  const seen = new Set<string>();
  const products: StoreProduct[] = [];
  for (const card of cards) {
    const id = productIdFromHref(card.href);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    products.push({
      id,
      name: card.name,
      url: new URL(card.href, store.base).toString(),
      imageUrl: card.image && card.image.startsWith("https://") ? card.image : null,
      ...parseCardText(card.name, card.text),
    });
  }
  return products;
}

// On the current results page, add a product and step it up to `quantity`.
// Returns the quantity the card shows afterwards (0 if it couldn't be added).
export async function addToCart(page: BrowserPage, stagehand: Stagehand, product: StoreProduct, quantity: number) {
  const readQuantity = async () => {
    const label = await page.evaluate((id: string) => {
      const card = [...document.querySelectorAll('div[role="group"]')].find((c) => c.querySelector(`a[href*="/products/${id}-"]`));
      return [...(card?.querySelectorAll("button") ?? [])].find((b) => /^increment quantity/i.test(b.getAttribute("aria-label") ?? ""))?.getAttribute("aria-label") ?? null;
    }, product.id);
    return quantityFromLabel(label);
  };

  let current = (await readQuantity()) ?? 0;
  if (current === 0) {
    const clicked = await page.evaluate((id: string) => {
      const card = [...document.querySelectorAll('div[role="group"]')].find((c) => c.querySelector(`a[href*="/products/${id}-"]`));
      const add = [...(card?.querySelectorAll("button") ?? [])].find((b) => /^add\b/i.test(b.getAttribute("aria-label") ?? b.textContent?.trim() ?? ""));
      add?.click();
      return Boolean(add);
    }, product.id);
    // The page changed in a way the code doesn't recognize: let Stagehand look
    if (!clicked) await stagehand.act(`click the Add button on the "${product.name}" product card`).catch(() => {});
    for (let i = 0; i < 10 && current === 0; i++) {
      await wait(400);
      current = (await readQuantity()) ?? 0;
    }
  }

  while (current > 0 && current < quantity) {
    await page.evaluate((id: string) => {
      const card = [...document.querySelectorAll('div[role="group"]')].find((c) => c.querySelector(`a[href*="/products/${id}-"]`));
      [...(card?.querySelectorAll("button") ?? [])].find((b) => /^increment quantity/i.test(b.getAttribute("aria-label") ?? ""))?.click();
    }, product.id);
    const before = current;
    for (let i = 0; i < 10 && current === before; i++) {
      await wait(400);
      current = (await readQuantity()) ?? current;
    }
    if (current === before) break;
  }
  return current;
}

// On the current results page, take a product out of the cart (step it down to 0)
export async function removeFromCart(page: BrowserPage, product: StoreProduct) {
  for (let i = 0; i < 15; i++) {
    const stepped = await page.evaluate((id: string) => {
      const card = [...document.querySelectorAll('div[role="group"]')].find((c) => c.querySelector(`a[href*="/products/${id}-"]`));
      const down = [...(card?.querySelectorAll("button") ?? [])].find((b) => /^(decrement quantity|remove)\b/i.test(b.getAttribute("aria-label") ?? ""));
      down?.click();
      return Boolean(down);
    }, product.id);
    if (!stepped) return true;
    await wait(700);
  }
  return false;
}
