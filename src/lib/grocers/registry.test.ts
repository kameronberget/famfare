import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { availableGrocers, chosenGrocers, isGrocerKey } from "./registry";

describe("grocer registry", () => {
  beforeEach(() => {
    vi.stubEnv("INSTACART_API_KEY", "key");
    vi.stubEnv("BROWSERBASE_API_KEY", "key");
    vi.stubEnv("BROWSERBASE_PROJECT_ID", "project");
    vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("offers only the stores this server is set up for", () => {
    expect(availableGrocers().map((g) => g.key)).toEqual(["instacart", "coborns", "cub_foods"]);
    vi.stubEnv("BROWSERBASE_API_KEY", "");
    expect(availableGrocers().map((g) => g.key)).toEqual(["instacart"]);
  });

  it("shows every available store until a family chooses", () => {
    expect(chosenGrocers({})).toEqual(["instacart", "coborns", "cub_foods"]);
    expect(chosenGrocers(null)).toEqual(["instacart", "coborns", "cub_foods"]);
  });

  it("keeps the family's choice, minus stores that aren't available", () => {
    expect(chosenGrocers({ grocers: ["coborns"] })).toEqual(["coborns"]);
    expect(chosenGrocers({ grocers: [] })).toEqual([]);
    vi.stubEnv("INSTACART_API_KEY", "");
    expect(chosenGrocers({ grocers: ["instacart", "coborns"] })).toEqual(["coborns"]);
  });

  it("recognizes store keys", () => {
    expect(isGrocerKey("coborns")).toBe(true);
    expect(isGrocerKey("walmart")).toBe(false);
  });
});
