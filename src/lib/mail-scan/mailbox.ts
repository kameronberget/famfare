// Reads recent inbox mail from Gmail or Microsoft Graph into one shape. Only
// what event extraction needs: sender, subject, date and the plain-text body.

import type { Provider } from "@/lib/oauth-providers";

export type MailMessage = {
  id: string;
  subject: string;
  from: string;
  receivedAt: string;
  text: string;
};

export class MailboxError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// Long emails are almost always newsletters or threads; the part that matters
// is near the top. Cut with a visible marker so the model knows.
export const MAX_BODY_CHARS = 12_000;

export function clipBody(text: string) {
  const clean = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return clean.length > MAX_BODY_CHARS ? `${clean.slice(0, MAX_BODY_CHARS)}\n[email continues; cut for length]` : clean;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// Good-enough HTML to text for emails that have no plain-text part
export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#\d+|[a-z]+);/gi, (match, code: string) =>
      code.startsWith("#") ? String.fromCharCode(Number(code.slice(1))) : (ENTITIES[code.toLowerCase()] ?? match),
    )
    .replace(/[ \t]+/g, " ")
    .replace(/\n /g, "\n");
}

async function getJson(url: string, accessToken: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, ...headers }, cache: "no-store" });
  if (!res.ok) throw new MailboxError(`Mailbox request failed (${res.status})`, res.status);
  return res.json();
}

// ---------------------------------------------------------------------------
// Gmail
// ---------------------------------------------------------------------------

type GmailPart = {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
  headers?: { name: string; value: string }[];
};

function decode(data: string) {
  return Buffer.from(data, "base64url").toString("utf8");
}

// Prefers text/plain anywhere in the MIME tree, then text/html
export function gmailBody(part: GmailPart): string {
  const find = (p: GmailPart, type: string): string | null => {
    if (p.mimeType === type && p.body?.data) return decode(p.body.data);
    for (const child of p.parts ?? []) {
      const found = find(child, type);
      if (found) return found;
    }
    return null;
  };
  const plain = find(part, "text/plain");
  if (plain) return plain;
  const html = find(part, "text/html");
  return html ? htmlToText(html) : "";
}

async function gmailMessages(accessToken: string, since: Date, limit: number, skip: Set<string>): Promise<MailMessage[]> {
  // Primary inbox only: skips promotions and social, which never hold family events
  const q = `in:inbox after:${Math.floor(since.getTime() / 1000)} -category:promotions -category:social`;
  const list = await getJson(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q, maxResults: String(limit) })}`,
    accessToken,
  );
  const ids: string[] = (list.messages ?? []).map((m: { id: string }) => m.id).filter((id: string) => !skip.has(id));

  const messages: MailMessage[] = [];
  for (const id of ids) {
    const msg = await getJson(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, accessToken);
    const header = (name: string) =>
      (msg.payload?.headers ?? []).find((h: { name: string }) => h.name.toLowerCase() === name)?.value ?? "";
    messages.push({
      id,
      subject: header("subject"),
      from: header("from"),
      receivedAt: new Date(Number(msg.internalDate) || Date.now()).toISOString(),
      text: clipBody(gmailBody(msg.payload ?? {})),
    });
  }
  return messages;
}

// ---------------------------------------------------------------------------
// Microsoft Graph (Outlook.com and Microsoft 365)
// ---------------------------------------------------------------------------

type GraphMessage = {
  id: string;
  subject?: string;
  receivedDateTime: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  body?: { contentType?: string; content?: string };
};

async function graphMessages(accessToken: string, since: Date, limit: number, skip: Set<string>): Promise<MailMessage[]> {
  const params = new URLSearchParams({
    $filter: `receivedDateTime ge ${since.toISOString()}`,
    $orderby: "receivedDateTime desc",
    $top: String(limit),
    $select: "id,subject,from,receivedDateTime,body",
  });
  const data = await getJson(`https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?${params}`, accessToken, {
    Prefer: 'outlook.body-content-type="text"',
  });
  return (data.value ?? []).filter((m: GraphMessage) => !skip.has(m.id)).map((m: GraphMessage) => {
    const sender = m.from?.emailAddress;
    const body = m.body?.content ?? "";
    return {
      id: m.id,
      subject: m.subject ?? "",
      from: sender ? (sender.name ? `${sender.name} <${sender.address}>` : (sender.address ?? "")) : "",
      receivedAt: new Date(m.receivedDateTime).toISOString(),
      text: clipBody(m.body?.contentType === "html" ? htmlToText(body) : body),
    };
  });
}

// Newest first: up to `limit` messages received after `since`, minus ids in `skip`
// (already read), which Gmail then doesn't download at all
export function recentMessages(provider: Provider, accessToken: string, since: Date, limit: number, skip: Set<string>) {
  return provider === "google"
    ? gmailMessages(accessToken, since, limit, skip)
    : graphMessages(accessToken, since, limit, skip);
}
