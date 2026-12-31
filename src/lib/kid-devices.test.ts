import { describe, expect, it } from "vitest";
import { clientKey, deviceLabel, formatKidCode, normalizeKidCode } from "./kid-devices";

describe("kid codes", () => {
  it("accepts codes however they're typed", () => {
    expect(normalizeKidCode(" abcd-2345 ")).toBe("ABCD2345");
    expect(normalizeKidCode("ABCD 2345")).toBe("ABCD2345");
    expect(formatKidCode("ABCD2345")).toBe("ABCD-2345");
  });
});

describe("clientKey", () => {
  it("keys on the first forwarded address, without storing it", () => {
    const key = clientKey("203.0.113.7, 10.0.0.1", null);
    expect(key).toBe(clientKey("203.0.113.7", "10.9.9.9"));
    expect(key).not.toContain("203.0.113.7");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(clientKey("198.51.100.2", null)).not.toBe(key);
  });

  it("falls back to the direct address", () => {
    expect(clientKey(null, "198.51.100.2")).toBe(clientKey("198.51.100.2", null));
  });
});

describe("deviceLabel", () => {
  it("names common devices", () => {
    expect(deviceLabel("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)")).toBe("iPad");
    expect(deviceLabel("Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari")).toBe("Android phone");
    expect(deviceLabel(null)).toBe("A device");
  });
});
