// OAuth settings for the accounts a parent can connect: Gmail, Outlook.com and
// Microsoft 365. Pure functions (no I/O) so they can be unit-tested; the token
// exchange and storage live in connected-accounts.ts.

export type Provider = "google" | "microsoft";
export type AccountType = "google" | "microsoft_personal" | "microsoft_work";

// What a parent picks on the Family page. Both Microsoft choices use the same
// app registration; the authority limits sign-in to personal or work accounts.
export const CONNECT_CHOICES = {
  google: { provider: "google", label: "Gmail", authority: null },
  outlook: { provider: "microsoft", label: "Outlook.com", authority: "consumers" },
  microsoft365: { provider: "microsoft", label: "Microsoft 365", authority: "organizations" },
} as const satisfies Record<string, { provider: Provider; label: string; authority: string | null }>;

export type ConnectChoice = keyof typeof CONNECT_CHOICES;

export function isConnectChoice(value: unknown): value is ConnectChoice {
  return typeof value === "string" && Object.hasOwn(CONNECT_CHOICES, value);
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  google: "Gmail",
  microsoft_personal: "Outlook.com",
  microsoft_work: "Microsoft 365",
};

// Read-only mail (to find school, sports and party emails); calendars to read,
// plus adding events a parent chooses to send there
const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
];
const MICROSOFT_SCOPES = ["openid", "email", "profile", "offline_access", "User.Read", "Mail.Read", "Calendars.ReadWrite"];

// Microsoft's tenant id for personal accounts (Outlook.com, Hotmail, Live)
const MICROSOFT_PERSONAL_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad";

export type ProviderCredentials = { clientId: string; clientSecret: string };

export function providerCredentials(provider: Provider): ProviderCredentials | null {
  const [clientId, clientSecret] =
    provider === "google"
      ? [process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET]
      : [process.env.MICROSOFT_CLIENT_ID, process.env.MICROSOFT_CLIENT_SECRET];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function microsoftBase(authority: string) {
  return `https://login.microsoftonline.com/${authority}/oauth2/v2.0`;
}

// The authority to use when refreshing tokens for an account
export function refreshAuthority(type: AccountType) {
  return type === "microsoft_personal" ? "consumers" : "organizations";
}

export function tokenEndpoint(provider: Provider, authority: string | null) {
  return provider === "google" ? "https://oauth2.googleapis.com/token" : `${microsoftBase(authority ?? "common")}/token`;
}

export function authorizeUrl(
  choice: ConnectChoice,
  opts: { clientId: string; redirectUri: string; state: string; codeChallenge: string },
) {
  const { provider, authority } = CONNECT_CHOICES[choice];
  const params = new URLSearchParams({
    client_id: opts.clientId,
    redirect_uri: opts.redirectUri,
    response_type: "code",
    state: opts.state,
    code_challenge: opts.codeChallenge,
    code_challenge_method: "S256",
  });
  if (provider === "google") {
    params.set("scope", GOOGLE_SCOPES.join(" "));
    // offline + consent: always return a refresh token, even on reconnect
    params.set("access_type", "offline");
    params.set("prompt", "consent select_account");
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }
  params.set("scope", MICROSOFT_SCOPES.join(" "));
  params.set("prompt", "select_account");
  return `${microsoftBase(authority!)}/authorize?${params}`;
}

export type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  id_token?: string;
};

export function parseTokenResponse(json: unknown): TokenResponse | null {
  if (!json || typeof json !== "object") return null;
  const t = json as Record<string, unknown>;
  if (typeof t.access_token !== "string") return null;
  const expiresIn = Number(t.expires_in);
  return {
    access_token: t.access_token,
    refresh_token: typeof t.refresh_token === "string" ? t.refresh_token : undefined,
    expires_in: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600,
    scope: typeof t.scope === "string" ? t.scope : undefined,
    id_token: typeof t.id_token === "string" ? t.id_token : undefined,
  };
}

export type AccountIdentity = {
  externalId: string;
  email: string;
  name: string | null;
  type: AccountType;
};

// Reads the id token's claims. It came straight from the provider's token
// endpoint over TLS, so the signature check is optional (OIDC Core 3.1.3.7);
// the audience is still checked so a token minted for another app is refused.
export function identityFromIdToken(provider: Provider, idToken: string, clientId: string): AccountIdentity | null {
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const str = (key: string) => (typeof claims[key] === "string" && claims[key] ? (claims[key] as string) : null);
  const aud = claims.aud;
  if (aud !== clientId && !(Array.isArray(aud) && aud.includes(clientId))) return null;

  const sub = str("sub");
  if (!sub) return null;
  if (provider === "google") {
    const email = str("email");
    if (!email || claims.email_verified === false) return null;
    return { externalId: sub, email, name: str("name"), type: "google" };
  }
  // Work accounts may omit `email`; preferred_username is their sign-in address
  const email = str("email") ?? str("preferred_username");
  if (!email) return null;
  const type = str("tid") === MICROSOFT_PERSONAL_TENANT ? "microsoft_personal" : "microsoft_work";
  return { externalId: str("oid") ?? sub, email, name: str("name"), type };
}

export function splitScopes(scope: string | undefined) {
  return (scope ?? "").split(/\s+/).filter(Boolean);
}

// Which features the granted scopes allow. Microsoft may return scopes with or
// without the Graph prefix, in any case. Accounts connected before adding
// events existed have read-only calendar access until they reconnect.
export function grantedAccess(scopes: string[]) {
  const has = (suffix: string) => scopes.some((s) => s.toLowerCase().endsWith(suffix.toLowerCase()));
  return {
    mail: has("/gmail.readonly") || has("mail.read"),
    calendar: has("/calendar.readonly") || has("calendars.read") || has("calendars.readwrite"),
    calendarWrite: has("/calendar.events") || has("calendars.readwrite"),
  };
}
