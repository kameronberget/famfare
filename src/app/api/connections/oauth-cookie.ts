import type { ConnectChoice } from "@/lib/oauth-providers";

// Ties an OAuth callback to the browser that started it: the state guards
// against forged callbacks, the verifier completes PKCE. Lives 10 minutes.
export const OAUTH_COOKIE = "ff_oauth";
export const OAUTH_COOKIE_PATH = "/api/connections";

export type OAuthCookie = { choice: ConnectChoice; state: string; verifier: string };

export function callbackUri(origin: string, provider: string) {
  return `${origin}/api/connections/callback/${provider}`;
}
