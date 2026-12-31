import { describe, expect, it } from "vitest";
import { nextFromConfirmLink, safeNextPath } from "./paths";

describe("safeNextPath", () => {
  it("allows only same-site paths", () => {
    expect(safeNextPath("/invite/abc")).toBe("/invite/abc");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
  });
});

describe("nextFromConfirmLink", () => {
  const params = (query: string) => new URLSearchParams(query);

  it("uses ?next= when the link has one", () => {
    expect(nextFromConfirmLink(params("token_hash=t&type=recovery&next=/reset-password"))).toBe("/reset-password");
    expect(nextFromConfirmLink(params("type=invite&next=/reset-password?welcome=1"))).toBe("/reset-password?welcome=1");
  });

  it("reads next from the sign-up's redirect, so invites survive confirmation", () => {
    const link = "token_hash=t&type=email&redirect_to=https://famfare.vercel.app/auth/confirm?next=%2Finvite%2Fabc";
    expect(nextFromConfirmLink(params(link))).toBe("/invite/abc");
  });

  it("falls back to home for missing, broken or off-site targets", () => {
    expect(nextFromConfirmLink(params("token_hash=t&type=email"))).toBe("/");
    expect(nextFromConfirmLink(params("redirect_to=not a url"))).toBe("/");
    expect(nextFromConfirmLink(params("redirect_to=https://famfare.vercel.app/auth/confirm?next=https://evil.example"))).toBe("/");
  });
});
