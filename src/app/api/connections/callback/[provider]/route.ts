import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { requireParentMode } from "@/lib/dal";
import { syncAccountCalendars } from "@/lib/calendar-sync/sync";
import { requestTokens, saveConnectedAccount } from "@/lib/connected-accounts";
import {
  CONNECT_CHOICES,
  identityFromIdToken,
  isConnectChoice,
  providerCredentials,
  splitScopes,
} from "@/lib/oauth-providers";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, callbackUri, type OAuthCookie } from "../../oauth-cookie";

function readCookie(request: NextRequest): OAuthCookie | null {
  try {
    const value = JSON.parse(request.cookies.get(OAUTH_COOKIE)?.value ?? "");
    return isConnectChoice(value?.choice) && typeof value.state === "string" && typeof value.verifier === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

function sameState(a: string, b: string) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

// Where Google and Microsoft send the parent back after the consent screen.
// Register these exact URLs with each provider:
//   {origin}/api/connections/callback/google
//   {origin}/api/connections/callback/microsoft
export async function GET(request: NextRequest, { params }: RouteContext<"/api/connections/callback/[provider]">) {
  const ctx = await requireParentMode();
  const { provider } = await params;
  const search = request.nextUrl.searchParams;
  const saved = readCookie(request);

  const done = (query: string) => {
    const response = NextResponse.redirect(new URL(`/family?${query}#connected-accounts`, request.url));
    response.cookies.set(OAUTH_COOKIE, "", { path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return response;
  };

  const choice = saved ? CONNECT_CHOICES[saved.choice] : null;
  const state = search.get("state");
  if (!saved || !choice || choice.provider !== provider || !state || !sameState(state, saved.state)) {
    return done("connect_error=expired");
  }
  // The parent pressed Cancel, or an organization blocks the app
  if (search.get("error")) {
    const code = search.get("error") === "access_denied" ? "cancelled" : "denied";
    return done(`connect_error=${code}`);
  }
  const code = search.get("code");
  const creds = providerCredentials(choice.provider);
  if (!code || !creds) return done("connect_error=failed");

  try {
    const { tokens } = await requestTokens(choice.provider, choice.authority, {
      grant_type: "authorization_code",
      code,
      code_verifier: saved.verifier,
      redirect_uri: callbackUri(request.nextUrl.origin, choice.provider),
    });
    const identity = tokens?.id_token ? identityFromIdToken(choice.provider, tokens.id_token, creds.clientId) : null;
    if (!tokens || !identity) return done("connect_error=failed");

    const accountId = await saveConnectedAccount({
      familyId: ctx.family.id,
      memberId: ctx.me.id,
      userId: ctx.user.id,
      provider: choice.provider,
      identity,
      tokens,
      scopes: splitScopes(tokens.scope),
    });
    // List their calendars now so the sharing choices are ready on return.
    // Best effort: the scheduled sync catches up if this fails.
    await syncAccountCalendars(accountId).catch((error) => console.error("Listing calendars failed", error));
    return done(`connected=${encodeURIComponent(identity.email)}`);
  } catch (error) {
    console.error("Connecting account failed", error);
    return done("connect_error=failed");
  }
}
