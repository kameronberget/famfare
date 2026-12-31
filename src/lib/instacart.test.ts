import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createShoppingListPage, InstacartError, isInstacartConfigured } from "./instacart";

describe("createShoppingListPage", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("INSTACART_API_KEY", "keys.test");
    vi.stubEnv("INSTACART_ENV", "development");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    fetchMock.mockReset();
  });

  it("posts a shopping-list page request and returns the link", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ products_link_url: "https://instacart.example/list?aff_id=1" }), { status: 200 }),
    );

    const url = await createShoppingListPage({
      title: "The Dev Family: Week of Dec 27",
      lineItems: [{ name: "ground beef", display_text: "Ground beef", line_item_measurements: [{ quantity: 2, unit: "pound" }] }],
      linkbackUrl: "https://app.famfare.test/list",
    });

    expect(url).toBe("https://instacart.example/list?aff_id=1");
    const [endpoint, init] = fetchMock.mock.calls[0];
    expect(endpoint).toBe("https://connect.dev.instacart.tools/idp/v1/products/products_link");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer keys.test");
    expect(JSON.parse(init.body)).toEqual({
      title: "The Dev Family: Week of Dec 27",
      link_type: "shopping_list",
      expires_in: 30,
      line_items: [{ name: "ground beef", display_text: "Ground beef", line_item_measurements: [{ quantity: 2, unit: "pound" }] }],
      landing_page_configuration: { partner_linkback_url: "https://app.famfare.test/list" },
    });
  });

  it("uses the production API when configured", async () => {
    vi.stubEnv("INSTACART_ENV", "production");
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ products_link_url: "https://x" }), { status: 200 }));
    await createShoppingListPage({ title: "t", lineItems: [{ name: "milk", display_text: "Milk" }] });
    expect(fetchMock.mock.calls[0][0]).toBe("https://connect.instacart.com/idp/v1/products/products_link");
  });

  it("surfaces Instacart's error message", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "Invalid quantity", code: 1001 } }), { status: 400 }),
    );
    await expect(createShoppingListPage({ title: "t", lineItems: [] })).rejects.toThrow(
      new InstacartError("Invalid quantity"),
    );
  });

  it("is off without an API key", async () => {
    vi.stubEnv("INSTACART_API_KEY", "");
    expect(isInstacartConfigured()).toBe(false);
    await expect(createShoppingListPage({ title: "t", lineItems: [] })).rejects.toBeInstanceOf(InstacartError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
