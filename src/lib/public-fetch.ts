import "server-only";
import { lookup } from "node:dns/promises";
import { isPublicAddress } from "@/lib/recipe-import/addresses";

// Fetching links parents paste (recipe pages, calendar feeds) without letting
// them reach anything private: public hosts only, every redirect re-checked,
// a size cap, and a timeout.
// Known gap: the address is checked before fetch() resolves the name again, so
// a hostile DNS server could swap addresses in between (DNS rebinding).

export class PageFetchError extends Error {}

export const MAX_BYTES = 3 * 1024 * 1024;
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

export async function readCapped(response: Response): Promise<string> {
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

// Requests a public URL, following redirects by hand so each hop is checked.
// Returns the first non-redirect response.
export async function fetchPublic(rawUrl: string, headers: Record<string, string>): Promise<{ response: Response; url: URL }> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new PageFetchError("That doesn't look like a web link.");
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url);
    const response = await fetch(url, { redirect: "manual", headers, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => {
      throw new PageFetchError("That website didn't respond.");
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new PageFetchError("That link redirects nowhere.");
      url = new URL(location, url);
      continue;
    }
    return { response, url };
  }
  throw new PageFetchError("That link redirects too many times.");
}

// A calendar feed's text (iCal / .ics)
export async function fetchPublicCalendar(rawUrl: string): Promise<string> {
  const { response } = await fetchPublic(rawUrl, {
    "User-Agent": "Mozilla/5.0 (compatible; FamfareCalendar/1.0)",
    Accept: "text/calendar, text/plain;q=0.9, */*;q=0.5",
  });
  if (!response.ok) throw new PageFetchError(`That calendar link returned an error (${response.status}).`);
  const body = await readCapped(response);
  // Feeds are served as text/calendar, text/plain or octet-stream; check the content instead
  if (!/BEGIN:VCALENDAR/i.test(body.slice(0, 4000))) throw new PageFetchError("That link isn't a calendar feed.");
  return body;
}
