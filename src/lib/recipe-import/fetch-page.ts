import "server-only";
import { fetchThroughBrowserbase } from "@/lib/grocers/browser";
import { fetchPublic, MAX_BYTES, PageFetchError, readCapped } from "@/lib/public-fetch";

export { PageFetchError };

// Answers that usually mean "we don't serve bots or cloud servers" rather than
// "this page doesn't exist"
export function isBlockedStatus(status: number) {
  return status === 401 || status === 403 || status === 429 || status === 503;
}

// Fetch a public web page's HTML on a parent's behalf (safety checks in public-fetch.ts)
export async function fetchPublicPage(rawUrl: string): Promise<{ html: string; url: string }> {
  const { response, url } = await fetchPublic(rawUrl, {
    "User-Agent": "Mozilla/5.0 (compatible; FamfareRecipeImport/1.0)",
    Accept: "text/html,application/xhtml+xml",
  });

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
    throw new PageFetchError("That website doesn't let apps read its recipes. Copy the recipe from the page and use Paste text instead.");
  }
  if (!response.ok) throw new PageFetchError(`That website returned an error (${response.status}).`);
  if (!/html/i.test(response.headers.get("content-type") ?? "")) throw new PageFetchError("That link isn't a web page.");
  return { html: await readCapped(response), url: url.href };
}
