import { NextResponse, type NextRequest } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { requireParentMode } from "@/lib/dal";
import { isConnectConfigured } from "@/lib/connected-accounts";
import { CONNECT_CHOICES, authorizeUrl, isConnectChoice, providerCredentials } from "@/lib/oauth-providers";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, callbackUri, type OAuthCookie } from "../../oauth-cookie";

// Starts connecting a parent's Gmail, Outlook.com or Microsoft 365 account:
// sends the browser to the provider's consent screen.
export async function GET(request: NextRequest, { params }: RouteContext<"/api/connections/connect/[choice]">) {
  await requireParentMode();
  const { choice } = await params;
  if (!isConnectChoice(choice)) return NextResponse.json({ error: "Unknown account type" }, { status: 404 });

  const { provider } = CONNECT_CHOICES[choice];
  const creds = providerCredentials(provider);
  if (!creds || !isConnectConfigured(provider)) {
    return NextResponse.redirect(new URL("/family?connect_error=unavailable", request.url));
  }

  const cookie: OAuthCookie = {
    choice,
    state: randomBytes(24).toString("base64url"),
    verifier: randomBytes(32).toString("base64url"),
  };
  const url = authorizeUrl(choice, {
    clientId: creds.clientId,
    redirectUri: callbackUri(request.nextUrl.origin, provider),
    state: cookie.state,
    codeChallenge: createHash("sha256").update(cookie.verifier).digest("base64url"),
  });

  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_COOKIE, JSON.stringify(cookie), {
    httpOnly: true,
    // Lax: sent on the provider's top-level redirect back to the callback
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: OAUTH_COOKIE_PATH,
    maxAge: 600,
  });
  return response;
}
