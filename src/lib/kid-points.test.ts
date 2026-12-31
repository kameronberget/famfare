import { describe, expect, it } from "vitest";
import { badgesFor, levelFor, totalPoints } from "./kid-points";

describe("levelFor", () => {
  it("starts everyone as a Taste Tester", () => {
    expect(levelFor(0)).toMatchObject({ number: 1, name: "Taste Tester", next: { name: "Kitchen Helper", toGo: 25, progress: 0 } });
  });

  it("tracks progress between levels", () => {
    const level = levelFor(90);
    expect(level).toMatchObject({ number: 3, name: "Junior Chef" });
    expect(level.next).toMatchObject({ name: "Sous Chef", toGo: 30 });
    expect(level.next!.progress).toBeCloseTo(0.5);
  });

  it("tops out", () => {
    expect(levelFor(9999)).toMatchObject({ name: "Legendary Chef", next: null });
  });
});

describe("badgesFor", () => {
  it("earns badges by how often each thing was done", () => {
    const entries = [
      ...Array(4).fill({ kind: "vote" }),
      { kind: "cooking" },
      ...Array(9).fill({ kind: "rating" }),
    ];
    const earned = badgesFor(entries).filter((b) => b.earned).map((b) => b.key);
    expect(earned).toEqual(["first-vote", "regular-voter", "little-chef"]);
  });
});

describe("totalPoints", () => {
  it("adds up the ledger", () => {
    expect(totalPoints([{ points: 5 }, { points: 20 }, { points: 2 }])).toBe(27);
  });
});
