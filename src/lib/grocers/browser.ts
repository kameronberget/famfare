import "server-only";
import Browserbase from "@browserbasehq/sdk";
import { Stagehand } from "@browserbasehq/stagehand";

// Remote browsers for local grocer carts. Browserbase runs the browser;
// Stagehand drives it. Page work is plain code where the site is predictable
// (see coborns.ts); Stagehand's AI is the fallback for anything unexpected.

export type BrowserPage = ReturnType<Stagehand["context"]["pages"]>[number];

export function isBrowserbaseConfigured() {
  return Boolean(process.env.BROWSERBASE_API_KEY && process.env.BROWSERBASE_PROJECT_ID && process.env.SUPABASE_SECRET_KEY);
}

let client: Browserbase | null = null;
function browserbase() {
  client ??= new Browserbase({ apiKey: process.env.BROWSERBASE_API_KEY });
  return client;
}

// A saved browser profile: keeps the parent signed in to the grocer between runs
export async function createContext() {
  const context = await browserbase().contexts.create({ projectId: process.env.BROWSERBASE_PROJECT_ID! });
  return context.id;
}

function stagehandFor(options: { sessionId?: string; contextId?: string; keepAlive?: boolean; timeoutSeconds?: number }) {
  return new Stagehand({
    env: "BROWSERBASE",
    apiKey: process.env.BROWSERBASE_API_KEY,
    projectId: process.env.BROWSERBASE_PROJECT_ID,
    // Run Stagehand here (not through Browserbase's hosted API) so model calls
    // use our Anthropic key and settings
    disableAPI: true,
    model: { modelName: "anthropic/claude-opus-5-5", apiKey: process.env.ANTHROPIC_API_KEY, thinkingEffort: "low" },
    verbose: 0,
    disablePino: true,
    keepAlive: options.keepAlive,
    ...(options.sessionId
      ? { browserbaseSessionID: options.sessionId }
      : {
          browserbaseSessionCreateParams: {
            projectId: process.env.BROWSERBASE_PROJECT_ID!,
            timeout: options.timeoutSeconds ?? 900,
            // persist: cookies (the grocer sign-in, the cart) are saved back to the context
            browserSettings: options.contextId ? { context: { id: options.contextId, persist: true } } : undefined,
          },
        }),
  });
}

export type BrowserSession = { stagehand: Stagehand; page: BrowserPage; sessionId: string };

// A new browser on the family's saved profile. keepAlive leaves it running
// after we disconnect (for a parent to sign in through Live View).
export async function openBrowser(contextId: string, options: { keepAlive?: boolean; timeoutSeconds?: number } = {}): Promise<BrowserSession> {
  const stagehand = stagehandFor({ contextId, ...options });
  await stagehand.init();
  const sessionId = stagehand.browserbaseSessionID;
  if (!sessionId) throw new Error("Browserbase didn't return a session");
  return { stagehand, page: stagehand.context.pages()[0], sessionId };
}

// Reconnect to a browser that's still running
export async function attachBrowser(sessionId: string): Promise<BrowserSession> {
  const stagehand = stagehandFor({ sessionId, keepAlive: true });
  await stagehand.init();
  return { stagehand, page: stagehand.context.pages()[0], sessionId };
}

// The watch-and-click view of a running browser, for a parent to sign in or watch
export async function liveViewUrl(sessionId: string) {
  const urls = await browserbase().sessions.debug(sessionId);
  return urls.debuggerFullscreenUrl;
}

// Fetch one page through Browserbase's network (with proxies), for sites that
// block requests from cloud servers. Returns null if Browserbase isn't set up.
export async function fetchThroughBrowserbase(url: string) {
  if (!process.env.BROWSERBASE_API_KEY) return null;
  const response = await browserbase().fetchAPI.create({ url, allowRedirects: true, proxies: true, format: "raw" });
  return {
    status: response.statusCode,
    contentType: response.contentType,
    body: typeof response.content === "string" ? response.content : "",
  };
}

// End a session now (saves its context and stops billing)
export async function releaseBrowser(sessionId: string) {
  await browserbase()
    .sessions.update(sessionId, { status: "REQUEST_RELEASE", projectId: process.env.BROWSERBASE_PROJECT_ID })
    .catch(() => {});
}
