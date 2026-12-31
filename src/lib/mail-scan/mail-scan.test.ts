import { describe, expect, it, vi } from "vitest";
import { extractEvents, SCAN_MODEL, type ExtractedEvent } from "./extract";
import { clipBody, gmailBody, htmlToText, MAX_BODY_CHARS, type MailMessage } from "./mailbox";
import { eventKey, matchMembers, suggestionFromEvent } from "./suggest";

const b64 = (s: string) => Buffer.from(s).toString("base64url");

describe("mailbox parsing", () => {
  it("prefers the plain-text part of a Gmail message", () => {
    const payload = {
      mimeType: "multipart/alternative",
      parts: [
        { mimeType: "text/html", body: { data: b64("<p>HTML</p>") } },
        { mimeType: "text/plain", body: { data: b64("Plain text") } },
      ],
    };
    expect(gmailBody(payload)).toBe("Plain text");
  });

  it("falls back to HTML converted to text", () => {
    expect(gmailBody({ mimeType: "text/html", body: { data: b64("<p>No school</p><p>Fri &amp; Mon</p>") } }).trim()).toBe(
      "No school\nFri & Mon",
    );
    expect(htmlToText("<style>p{}</style>Hi<br>there&#33;")).toBe("Hi\nthere!");
  });

  it("clips very long bodies with a visible marker", () => {
    const clipped = clipBody("x".repeat(MAX_BODY_CHARS + 50));
    expect(clipped.length).toBeLessThan(MAX_BODY_CHARS + 60);
    expect(clipped).toContain("cut for length");
    expect(clipBody("short\n\n\n\nbody")).toBe("short\n\nbody");
  });
});

const members = [
  { id: "m-emma", display_name: "Emma" },
  { id: "m-jack", display_name: "Jack O." },
];

const event = (overrides: Partial<ExtractedEvent> = {}): ExtractedEvent => ({
  title: "Emma soccer game",
  date: "2027-01-09",
  start_time: "09:00",
  end_date: null,
  end_time: "10:00",
  location: "Field 3",
  description: null,
  event_type: "sports",
  for_members: ["Emma"],
  ...overrides,
});

describe("suggestionFromEvent", () => {
  const ctx = { timezone: "America/Chicago", members, now: new Date("2027-01-05T12:00:00Z") };

  it("builds a suggestion with times and matched members", () => {
    expect(suggestionFromEvent(event(), ctx)).toMatchObject({
      title: "Emma soccer game",
      starts_at: "2027-01-09T15:00:00.000Z",
      member_ids: ["m-emma"],
      event_type: "sports",
    });
  });

  it("drops past, untitled and malformed events", () => {
    expect(suggestionFromEvent(event({ date: "2027-01-02" }), ctx)).toBeNull();
    expect(suggestionFromEvent(event({ title: "  " }), ctx)).toBeNull();
    expect(suggestionFromEvent(event({ date: "soon" }), ctx)).toBeNull();
  });

  it("keeps an all-day event that's still going on today", () => {
    const today = event({ date: "2027-01-05", start_time: null, end_time: null });
    expect(suggestionFromEvent(today, ctx)?.all_day).toBe(true);
  });
});

describe("matchMembers and eventKey", () => {
  it("matches first names, ignoring case", () => {
    expect(matchMembers(["emma", "Jack Olson", "Grandma"], members)).toEqual(["m-emma", "m-jack"]);
  });

  it("keys events by title and start", () => {
    expect(eventKey({ title: " Picture Day ", starts_at: "2027-01-09T15:00:00Z" })).toBe(
      eventKey({ title: "picture day", starts_at: "2027-01-09T15:00:00.000Z" }),
    );
  });
});

describe("extractEvents", () => {
  const messages: MailMessage[] = [
    { id: "a", subject: "No school Friday", from: "School <office@school.org>", receivedAt: "2027-01-04T15:00:00Z", text: "…" },
    { id: "b", subject: "Sale!", from: "Store <deals@store.com>", receivedAt: "2027-01-04T16:00:00Z", text: "…" },
  ];
  const ctx = { today: "2027-01-05", timezone: "America/Chicago", memberNames: ["Emma", "Jack"] };

  function fakeClient(response: Record<string, unknown>) {
    const parse = vi.fn().mockResolvedValue({ model: SCAN_MODEL, stop_reason: "end_turn", ...response });
    return { client: { beta: { messages: { parse } } } as never, parse };
  }

  it("asks Claude about the batch and keys events by email id", async () => {
    const { client, parse } = fakeClient({
      parsed_output: {
        emails: [
          { email_id: "a", events: [event({ title: "No school" })] },
          { email_id: "b", events: [] },
          { email_id: "made-up", events: [event()] },
        ],
      },
    });
    const { events, model } = await extractEvents(messages, ctx, client);

    expect(model).toBe(SCAN_MODEL);
    expect(events.get("a")?.[0].title).toBe("No school");
    expect(events.get("b")).toEqual([]);
    expect(events.has("made-up")).toBe(false);

    const params = parse.mock.calls[0][0];
    expect(params).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default", output_config: { effort: "low" } });
    const prompt = params.messages[0].content as string;
    expect(prompt).toContain("Today is 2027-01-05");
    expect(prompt).toContain('<email id="a">');
    expect(prompt).toContain("Emma, Jack");
  });

  it("returns nothing (so emails retry) on a refusal or cut-off answer", async () => {
    for (const stop_reason of ["refusal", "max_tokens"]) {
      const { client } = fakeClient({ stop_reason, parsed_output: null });
      expect((await extractEvents(messages, ctx, client)).events.size).toBe(0);
    }
  });
});
