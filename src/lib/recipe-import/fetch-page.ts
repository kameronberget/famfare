import "server-only";
import { lookup } from "node:dns/promises";
import { fetchThroughBrowserbase } from "@/lib/grocers/browser";
import { isPublicAddress } from "./addresses";

export class PageFetchError extends Error {}

// Answers that usually mean "we don't serve bots or cloud servers" rather than
// "this page doesn't exist"
export function isBlockedStatus(status: number) {
  return status === 401 || status === 403 || status === 429 || status === 503;
}

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 10_000;

async function assertPublicHost(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new PageFetchError("Only web links work.");
  if (url.username || url.password) throw new PageFetchError("That link isn't supported.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new PageFetchError("That link isn't supported.");

  // Every address the name resolves to must be public (blocks localhost,
  // private networks and cloud metadata endpoints)
  const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true }).catch(() => {
    throw new PageFetchError("We couldn't find that website.");
  });
  if (addresses.length === 0 || addresses.some((a) => !isPublicAddress(a.address))) {
    throw new PageFetchError("That link isn't supported.");
  }
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new PageFetchError("That page is too large to import.");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

// Fetch a public web page's HTML on a parent's behalf. Redirects are followed
// by hand so every hop is re-checked.
// Known gap: the address is checked before fetch() resolves the name again, so
// a hostile DNS server could swap addresses in between (DNS rebinding).
export async function fetchPublicPage(rawUrl: string): Promise<{ html: string; url: string }> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new PageFetchError("That doesn't look like a web link.");
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url);
    const response = await fetch(url, {
      redirect: "manual",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; FamfareRecipeImport/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => {
      throw new PageFetchError("That website didn't respond.");
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new PageFetchError("That link redirects nowhere.");
      url = new URL(location, url);
      continue;
    }
    // Many recipe sites refuse requests from cloud servers; try once more
    // through Browserbase's network before giving up
    if (isBlockedStatus(response.status)) {
      const viaBrowserbase = await fetchThroughBrowserbase(url.href).catch((error) => {
        console.error("Browserbase fetch failed", url.host, error);
        return null;
      });
      if (viaBrowserbase && viaBrowserbase.status >= 200 && viaBrowserbase.status < 300 && /html/i.test(viaBrowserbase.contentType)) {
        if (viaBrowserbase.body.length > MAX_BYTES) throw new PageFetchError("That page is too large to import.");
        return { html: viaBrowserbase.body, url: url.href };
      }
      // Shows in the server logs which way it failed
      console.warn("Recipe site blocked the import", {
        host: url.host,
        direct: response.status,
        browserbase: viaBrowserbase ? `${viaBrowserbase.status} ${viaBrowserbase.contentType}` : "not configured or failed",
      });
      throw new PageFetchError(
        "That website doesn't let apps read its recipes. Copy the recipe from the page and use Paste text instead.",
      );
    }
    if (!response.ok) throw new PageFetchError(`That website returned an error (${response.status}).`);
    if (!/html/i.test(response.headers.get("content-type") ?? "")) {
      throw new PageFetchError("That link isn't a web page.");
    }
    return { html: await readCapped(response), url: url.href };
  }
  throw new PageFetchError("That link redirects too many times.");
}
