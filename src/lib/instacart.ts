import "server-only";
import type { InstacartLineItem } from "./instacart-items";

// Instacart Developer Platform: "Create shopping list page".
// The parent picks a store and checks out on Instacart; affiliate tracking
// parameters come back on the returned URL when the account has them.

const BASE_URLS = {
  development: "https://connect.dev.instacart.tools",
  production: "https://connect.instacart.com",
};

export function isInstacartConfigured() {
  return Boolean(process.env.INSTACART_API_KEY);
}

export class InstacartError extends Error {}

export async function createShoppingListPage(input: {
  title: string;
  lineItems: InstacartLineItem[];
  linkbackUrl?: string;
}): Promise<string> {
  const apiKey = process.env.INSTACART_API_KEY;
  if (!apiKey) throw new InstacartError("Instacart isn't connected yet.");

  const baseUrl =
    process.env.INSTACART_ENV === "production" ? BASE_URLS.production : BASE_URLS.development;

  const response = await fetch(`${baseUrl}/idp/v1/products/products_link`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: input.title,
      link_type: "shopping_list",
      expires_in: 30,
      line_items: input.lineItems,
      landing_page_configuration: input.linkbackUrl
        ? { partner_linkback_url: input.linkbackUrl }
        : undefined,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  const body = (await response.json().catch(() => null)) as
    | { products_link_url?: string; error?: { message?: string } }
    | null;

  if (!response.ok || !body?.products_link_url) {
    throw new InstacartError(body?.error?.message ?? `Instacart returned ${response.status}`);
  }
  return body.products_link_url;
}
