import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  parseTokenResponse,
  providerCredentials,
  refreshAuthority,
  tokenEndpoint,
  type AccountIdentity,
  type AccountType,
  type Provider,
  type TokenResponse,
} from "@/lib/oauth-providers";

// What Vault holds for each connected account
type StoredTokens = { refresh_token: string; access_token: string };

// Refresh a little early so a token doesn't expire mid-request
const EXPIRY_MARGIN_MS = 2 * 60 * 1000;

export function isConnectConfigured(provider: Provider) {
  return Boolean(providerCredentials(provider) && process.env.SUPABASE_SECRET_KEY);
}

export async function requestTokens(provider: Provider, authority: string | null, body: Record<string, string>) {
  const creds = providerCredentials(provider);
  if (!creds) throw new Error(`${provider} OAuth is not configured`);
  const res = await fetch(tokenEndpoint(provider, authority), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: creds.clientId, client_secret: creds.clientSecret, ...body }),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, tokens: res.ok ? parseTokenResponse(json) : null, error: json?.error as string | undefined };
}

async function readTokens(accountId: string): Promise<StoredTokens | null> {
  const { data } = await createAdminClient().rpc("get_connected_account_tokens", { p_account_id: accountId });
  if (!data) return null;
  try {
    return JSON.parse(data) as StoredTokens;
  } catch {
    return null;
  }
}

async function writeTokens(accountId: string, tokens: StoredTokens) {
  const { error } = await createAdminClient().rpc("set_connected_account_tokens", {
    p_account_id: accountId,
    p_tokens: JSON.stringify(tokens),
  });
  if (error) throw new Error(`Couldn't store tokens: ${error.message}`);
}

function expiresAt(tokens: TokenResponse) {
  return new Date(Date.now() + tokens.expires_in * 1000).toISOString();
}

// Saves a newly connected (or reconnected) account and its tokens.
export async function saveConnectedAccount(input: {
  familyId: string;
  memberId: string;
  userId: string;
  provider: Provider;
  identity: AccountIdentity;
  tokens: TokenResponse;
  scopes: string[];
}) {
  const admin = createAdminClient();
  // Service role bypasses RLS: every value here comes from the verified session
  const { data: account, error } = await admin
    .from("connected_accounts")
    .upsert(
      {
        family_id: input.familyId,
        member_id: input.memberId,
        user_id: input.userId,
        provider: input.provider,
        account_type: input.identity.type,
        external_account_id: input.identity.externalId,
        email: input.identity.email,
        display_name: input.identity.name,
        scopes: input.scopes,
        access_token_expires_at: expiresAt(input.tokens),
        status: "active",
        last_error: null,
      },
      { onConflict: "user_id,provider,external_account_id" },
    )
    .select("id")
    .single();
  if (error || !account) throw new Error(`Couldn't save the account: ${error?.message}`);

  // A reconnect without a new refresh token keeps the one already stored
  const refreshToken = input.tokens.refresh_token ?? (await readTokens(account.id))?.refresh_token;
  if (!refreshToken) throw new Error("The provider didn't return a refresh token");
  await writeTokens(account.id, { refresh_token: refreshToken, access_token: input.tokens.access_token });
  return account.id;
}

// A current access token for calling Gmail, Google Calendar or Microsoft Graph,
// refreshing it if needed. Returns null when the parent has to reconnect (they
// revoked access, changed their password, or an admin removed the app); the
// account is marked so the Family page can ask them to.
export async function getAccessToken(accountId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data: account } = await admin
    .from("connected_accounts")
    .select("provider, account_type, access_token_expires_at, status")
    .eq("id", accountId)
    .maybeSingle();
  if (!account || account.status !== "active") return null;

  const stored = await readTokens(accountId);
  if (!stored) return null;
  const expires = account.access_token_expires_at ? Date.parse(account.access_token_expires_at) : 0;
  if (expires - EXPIRY_MARGIN_MS > Date.now()) return stored.access_token;

  const provider = account.provider as Provider;
  const authority = provider === "microsoft" ? refreshAuthority(account.account_type as AccountType) : null;
  const { ok, tokens, error } = await requestTokens(provider, authority, {
    grant_type: "refresh_token",
    refresh_token: stored.refresh_token,
  });

  if (!ok || !tokens) {
    // invalid_grant means the refresh token is dead; anything else may be temporary
    const dead = error === "invalid_grant";
    await admin
      .from("connected_accounts")
      .update({ status: dead ? "needs_reconnect" : "active", last_error: error ?? "token refresh failed" })
      .eq("id", accountId);
    return null;
  }

  // Microsoft rotates refresh tokens; Google usually keeps the old one
  await writeTokens(accountId, {
    refresh_token: tokens.refresh_token ?? stored.refresh_token,
    access_token: tokens.access_token,
  });
  await admin
    .from("connected_accounts")
    .update({ access_token_expires_at: expiresAt(tokens), last_error: null })
    .eq("id", accountId);
  return tokens.access_token;
}

// Best effort: tell Google to drop the grant. Microsoft has no per-app revoke
// endpoint; the parent can remove Famfare at account.microsoft.com or
// myapps.microsoft.com.
export async function revokeAtProvider(accountId: string, provider: Provider) {
  if (provider !== "google") return;
  const stored = await readTokens(accountId);
  if (!stored) return;
  await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: stored.refresh_token }),
    cache: "no-store",
  }).catch(() => {});
}
