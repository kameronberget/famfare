import { describe, expect, it } from "vitest";
import { isBlockedStatus } from "./fetch-page";

describe("isBlockedStatus", () => {
  it("retries answers that usually mean 'no bots or cloud servers'", () => {
    for (const status of [401, 403, 429, 503]) expect(isBlockedStatus(status)).toBe(true);
  });

  it("doesn't retry pages that are simply missing or broken", () => {
    for (const status of [200, 404, 410, 500]) expect(isBlockedStatus(status)).toBe(false);
  });
});
