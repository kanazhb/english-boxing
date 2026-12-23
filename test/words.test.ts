import { describe, expect, it } from "vitest";

// The original kana whole-word feature was removed in the English version;
// word-bank coverage lives in game.test.ts.
describe("words", () => {
  it("is covered by game.test.ts", () => {
    expect(true).toBe(true);
  });
});
