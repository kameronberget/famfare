import { describe, expect, it, vi } from "vitest";
import { deliver } from "./push";

const sub = (id: string) => ({ id, endpoint: `https://push.example/${id}`, p256dh: "key", auth: "secret" });

describe("deliver", () => {
  it("sends the payload to every subscription", async () => {
    const send = vi.fn().mockResolvedValue({});
    const result = await deliver([sub("a"), sub("b")], { title: "Time to vote!", body: "Pick your meals", url: "/vote" }, send);

    expect(result).toEqual({ sent: ["a", "b"], gone: [], failed: [] });
    expect(send).toHaveBeenCalledWith(
      { endpoint: "https://push.example/a", keys: { p256dh: "key", auth: "secret" } },
      JSON.stringify({ title: "Time to vote!", body: "Pick your meals", url: "/vote" }),
    );
  });

  it("flags expired subscriptions for cleanup and keeps going", async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("Gone"), { statusCode: 410 }))
      .mockRejectedValueOnce(Object.assign(new Error("Server error"), { statusCode: 500 }))
      .mockResolvedValueOnce({});
    const result = await deliver([sub("gone"), sub("flaky"), sub("ok")], { title: "t", body: "b" }, send);

    expect(result).toEqual({ sent: ["ok"], gone: ["gone"], failed: ["flaky"] });
  });
});
