import { describe, expect, it, vi } from "vitest";
import { MATCH_MODEL, matchProducts, type MatchRequest } from "./match";

const eggs = { id: "18655792", name: "Food Club White Large Eggs", size: "12 ct", priceCents: 199, url: "https://x/1", imageUrl: null };
const beef = { id: "555", name: "Ground Beef 85% Lean", size: "1 lb", priceCents: 599, url: "https://x/2", imageUrl: null };

const requests: MatchRequest[] = [
  { key: "0", want: "1 dozen large eggs", usualProductId: eggs.id, candidates: [eggs] },
  { key: "1", want: "2 lb ground beef", usualProductId: null, candidates: [beef] },
  { key: "2", want: "saffron", usualProductId: null, candidates: [] },
];

function fakeClient(parsed: unknown, extra: Record<string, unknown> = {}) {
  const parse = vi.fn().mockResolvedValue({
    model: MATCH_MODEL,
    stop_reason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 200 },
    parsed_output: parsed,
    ...extra,
  });
  return { client: { beta: { messages: { parse } } } as never, parse };
}

describe("matchProducts", () => {
  it("asks once for the whole list and returns picks by key", async () => {
    const { client, parse } = fakeClient({
      matches: [
        { key: "0", product_id: eggs.id, quantity: 1, sure: true, reason: "usual eggs" },
        { key: "1", product_id: beef.id, quantity: 2, sure: false, reason: "two 1 lb packs" },
      ],
    });
    const { matches, tokens } = await matchProducts(requests, {}, client);

    expect(tokens).toBe(1200);
    expect(matches.get("1")).toEqual({ key: "1", productId: beef.id, quantity: 2, sure: false, reason: "two 1 lb packs" });
    expect(parse).toHaveBeenCalledTimes(1);
    const params = parse.mock.calls[0][0];
    expect(params).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default", output_config: { effort: "low" } });
    const prompt = params.messages[0].content as string;
    expect(prompt).toContain("List says: 2 lb ground beef");
    expect(prompt).toContain("[usual]");
    // Items with no search results aren't sent
    expect(prompt).not.toContain("saffron");
  });

  it("passes the family's preferences along", async () => {
    const { client, parse } = fakeClient({ matches: [] });
    await matchProducts(requests, { preferences: "Kemps milk. No peanuts." }, client);
    const prompt = parse.mock.calls[0][0].messages[0].content as string;
    expect(prompt).toContain("<family_preferences>\nKemps milk. No peanuts.\n</family_preferences>");
  });

  it("ignores product ids that weren't offered and clamps quantities", async () => {
    const { client } = fakeClient({
      matches: [
        { key: "0", product_id: "made-up", quantity: 1, sure: true, reason: "?" },
        { key: "1", product_id: beef.id, quantity: 40, sure: true, reason: "lots" },
      ],
    });
    const { matches } = await matchProducts(requests, {}, client);
    expect(matches.get("0")?.productId).toBeNull();
    expect(matches.get("1")?.quantity).toBe(12);
  });

  it("returns no picks on a refusal, and skips the call when nothing was found", async () => {
    const { client } = fakeClient(null, { stop_reason: "refusal" });
    expect((await matchProducts(requests, {}, client)).matches.size).toBe(0);

    const { client: unused, parse } = fakeClient({ matches: [] });
    await matchProducts([requests[2]], {}, unused);
    expect(parse).not.toHaveBeenCalled();
  });
});
