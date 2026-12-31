import { describe, expect, it } from "vitest";
import {
  authorizeUrl,
  grantedAccess,
  identityFromIdToken,
  isConnectChoice,
  parseTokenResponse,
  splitScopes,
  tokenEndpoint,
} from "./oauth-providers";

const opts = { clientId: "client-1", redirectUri: "https://famfare.app/cb", state: "st", codeChallenge: "ch" };

function idToken(claims: Record<string, unknown>) {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${part({ alg: "RS256" })}.${part(claims)}.sig`;
}

describe("authorizeUrl", () => {
  it("asks Google for offline, read-only mail and calendar access", () => {
    const url = new URL(authorizeUrl("google", opts));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("scope")).toContain("gmail.readonly");
    expect(url.searchParams.get("scope")).toContain("calendar.readonly");
    expect(url.searchParams.get("scope")).toContain("calendar.events");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("state")).toBe("st");
  });

  it("limits Outlook.com to personal accounts and 365 to work accounts", () => {
    expect(authorizeUrl("outlook", opts)).toContain("login.microsoftonline.com/consumers/");
    expect(authorizeUrl("microsoft365", opts)).toContain("login.microsoftonline.com/organizations/");
    const scope = new URL(authorizeUrl("outlook", opts)).searchParams.get("scope");
    expect(scope).toContain("offline_access");
    expect(scope).toContain("Mail.Read");
    expect(scope).toContain("Calendars.ReadWrite");
  });
});

describe("tokenEndpoint", () => {
  it("uses the authority for Microsoft", () => {
    expect(tokenEndpoint("google", null)).toBe("https://oauth2.googleapis.com/token");
    expect(tokenEndpoint("microsoft", "consumers")).toBe("https://login.microsoftonline.com/consumers/oauth2/v2.0/token");
  });
});

describe("isConnectChoice", () => {
  it("accepts only known choices", () => {
    expect(isConnectChoice("google")).toBe(true);
    expect(isConnectChoice("microsoft365")).toBe(true);
    expect(isConnectChoice("toString")).toBe(false);
    expect(isConnectChoice("yahoo")).toBe(false);
  });
});

describe("parseTokenResponse", () => {
  it("requires an access token and defaults the lifetime", () => {
    expect(parseTokenResponse({ error: "invalid_grant" })).toBeNull();
    expect(parseTokenResponse({ access_token: "a" })).toMatchObject({ access_token: "a", expires_in: 3600 });
    expect(parseTokenResponse({ access_token: "a", refresh_token: "r", expires_in: "1800" })).toMatchObject({
      refresh_token: "r",
      expires_in: 1800,
    });
  });
});

describe("identityFromIdToken", () => {
  it("reads a verified Google account", () => {
    const token = idToken({ aud: "client-1", sub: "g-1", email: "mom@gmail.com", email_verified: true, name: "Mom" });
    expect(identityFromIdToken("google", token, "client-1")).toEqual({
      externalId: "g-1",
      email: "mom@gmail.com",
      name: "Mom",
      type: "google",
    });
  });

  it("refuses tokens for another app or unverified Google email", () => {
    expect(identityFromIdToken("google", idToken({ aud: "other", sub: "g", email: "a@b.c" }), "client-1")).toBeNull();
    expect(
      identityFromIdToken("google", idToken({ aud: "client-1", sub: "g", email: "a@b.c", email_verified: false }), "client-1"),
    ).toBeNull();
    expect(identityFromIdToken("google", "not-a-jwt", "client-1")).toBeNull();
  });

  it("tells personal Microsoft accounts from work accounts", () => {
    const personal = idToken({
      aud: "client-1",
      sub: "s",
      oid: "o-1",
      tid: "9188040d-6c67-4c5b-b112-36a304b66dad",
      email: "dad@outlook.com",
    });
    expect(identityFromIdToken("microsoft", personal, "client-1")).toMatchObject({
      externalId: "o-1",
      email: "dad@outlook.com",
      type: "microsoft_personal",
    });
    const work = idToken({ aud: "client-1", sub: "s", oid: "o-2", tid: "contoso", preferred_username: "dad@contoso.com" });
    expect(identityFromIdToken("microsoft", work, "client-1")).toMatchObject({
      email: "dad@contoso.com",
      type: "microsoft_work",
    });
  });
});

describe("grantedAccess", () => {
  it("reports which features the scopes allow", () => {
    expect(grantedAccess(splitScopes("openid email https://www.googleapis.com/auth/gmail.readonly"))).toEqual({
      mail: true,
      calendar: false,
      calendarWrite: false,
    });
    // Connected before adding events existed: read-only calendar
    expect(
      grantedAccess(splitScopes("https://graph.microsoft.com/Calendars.Read https://graph.microsoft.com/Mail.Read openid")),
    ).toEqual({ mail: true, calendar: true, calendarWrite: false });
    expect(grantedAccess(splitScopes("Mail.Read Calendars.ReadWrite"))).toEqual({ mail: true, calendar: true, calendarWrite: true });
    expect(
      grantedAccess(
        splitScopes("https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events"),
      ),
    ).toEqual({ mail: false, calendar: true, calendarWrite: true });
  });
});
