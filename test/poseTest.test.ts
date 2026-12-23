import { describe, expect, it } from "vitest";
import { PoseTest } from "../src/game/poseTest";

describe("the pose test", () => {
  it("counts each recognised punch apart", () => {
    const test = new PoseTest();
    expect(test.counts).toEqual({ hook_left: 0, hook_right: 0, uppercut_left: 0, uppercut_right: 0 });
    expect(test.move({ name: "hook_left", probability: 0.61 }, 1)).toBe("hook_left");
    expect(test.move({ name: "hook_left", probability: 0.72 }, 2)).toBe("hook_left");
    expect(test.move({ name: "uppercut_right", probability: 0.66 }, 3)).toBe("uppercut_right");
    expect(test.counts).toEqual({ hook_left: 2, hook_right: 0, uppercut_left: 0, uppercut_right: 1 });
  });

  it("remembers the last recognised punch, its probability and time", () => {
    const test = new PoseTest();
    test.move({ name: "hook_left", probability: 0.6 }, 1);
    test.move({ name: "uppercut_left", probability: 0.83 }, 4.5);
    expect(test.last).toEqual({ punch: "uppercut_left", probability: 0.83, at: 4.5 });
  });

  it("notes moves which are not answers without counting them", () => {
    const test = new PoseTest();
    test.move({ name: "hook_right", probability: 0.7 }, 1);
    expect(test.move({ name: "straight_left", probability: 0.9 }, 2)).toBeNull();
    expect(test.lastOther).toEqual({ name: "straight_left", at: 2 });
    expect(test.counts.hook_right).toBe(1);
    expect(test.last).toEqual({ punch: "hook_right", probability: 0.7, at: 1 });
  });

  it("remembers where a recognised punch came from, for tuning rules", () => {
    const test = new PoseTest();
    const detail = "起0.42 顶-0.18 升0.63 横0.15 肘0.22 位0.20";
    test.move({ name: "uppercut_right", probability: 0.64, source: "rule", detail }, 2);
    test.move({ name: "hook_right", probability: 0.7, source: "model" }, 3);
    expect(test.last).toEqual({ punch: "hook_right", probability: 0.7, at: 3, source: "model" });
    test.move({ name: "uppercut_right", probability: 0.64, source: "rule", detail }, 4);
    expect(test.last).toEqual({ punch: "uppercut_right", probability: 0.64, at: 4, source: "rule", detail });
  });

  it("ignores none and clears everything on reset", () => {
    const test = new PoseTest();
    test.move({ name: "none", probability: 0.99 }, 1);
    test.move({ name: "hook_left", probability: 0.7 }, 2);
    test.move({ name: "kick_right", probability: 0.8 }, 3);
    test.reset();
    expect(test.counts).toEqual({ hook_left: 0, hook_right: 0, uppercut_left: 0, uppercut_right: 0 });
    expect(test.last).toBeNull();
    expect(test.lastOther).toBeNull();
  });
});
