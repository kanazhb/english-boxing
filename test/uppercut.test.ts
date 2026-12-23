import { describe, expect, it } from "vitest";
import { UppercutDetector, type UppercutMove } from "../src/vision/uppercut";

interface PoseOptions {
  wrist: [number, number];
  elbow?: [number, number];
  leftWrist?: [number, number];
  leftElbow?: [number, number];
  wristScore?: number;
  leftWristScore?: number;
  /** Show the player as the camera sees them mirrored (right side on the left of the frame). */
  mirrored?: boolean;
}

/** Build a pose in torso units (shoulder middle at (0, 0), hip middle at (0, 1)), in pixels. */
function pose({
  wrist,
  elbow = [0.45, 0.35],
  leftWrist = [-0.4, 0.15],
  leftElbow = [-0.55, 0.35],
  wristScore = 0.9,
  leftWristScore = 0.9,
  mirrored = false,
}: PoseOptions): Float32Array {
  const base: [number, number][] = [
    [0, -0.6], // 0 nose
    [-0.1, -0.62],
    [0.1, -0.62],
    [-0.18, -0.55],
    [0.18, -0.55],
    [-0.45, 0], // 5 left shoulder
    [0.45, 0], // 6 right shoulder
    leftElbow, // 7 left elbow
    elbow, // 8 right elbow
    leftWrist, // 9 left wrist
    wrist, // 10 right wrist
    [-0.2, 1], // 11 left hip
    [0.2, 1], // 12 right hip
    [-0.2, 1.85], // 13 left knee
    [0.2, 1.85], // 14 right knee
    [-0.2, 2.7], // 15 left ankle
    [0.2, 2.7], // 16 right ankle
  ];
  const numbers = new Float32Array(51);
  for (let i = 0; i < 17; i++) {
    numbers[i * 3] = 320 + (mirrored ? -1 : 1) * base[i][0] * 100;
    numbers[i * 3 + 1] = 50 + base[i][1] * 100;
    numbers[i * 3 + 2] = i === 10 ? wristScore : i === 9 ? leftWristScore : 0.9;
  }
  return numbers;
}

/** The right elbow follows the wrist loosely, hanging well below it. */
function arm(wrist: [number, number]): PoseOptions {
  return { wrist, elbow: [wrist[0] * 0.9 + 0.05, Math.max(wrist[1] + 0.2, wrist[1] * 0.5 + 0.28)] };
}

/** The left elbow follows the wrist loosely, hanging well below it; the right fist rests low. */
function leftArm(wrist: [number, number]): PoseOptions {
  return {
    wrist: [0.35, 0.45],
    elbow: [0.45, 0.35],
    leftWrist: wrist,
    leftElbow: [wrist[0] * 0.9 - 0.05, Math.max(wrist[1] + 0.2, wrist[1] * 0.5 + 0.28)],
  };
}

/** A right uppercut: low guard first, then the fist drives up over 0.25 s. */
const RIGHT_PATH: [number, [number, number]][] = [
  [0, [0.35, 0.45]],
  [0.05, [0.35, 0.45]],
  [0.1, [0.35, 0.45]],
  [0.15, [0.35, 0.45]],
  [0.2, [0.3, 0.24]],
  [0.25, [0.25, 0.03]],
  [0.3, [0.2, -0.18]],
  [0.35, [0.15, -0.25]],
];

/** The same uppercut with the left fist. */
const LEFT_PATH: [number, [number, number]][] = RIGHT_PATH.map(([t, [x, y]]): [number, [number, number]] => [t, [-x, y]]);

/** Feed a right uppercut; returns the moves it fired. */
function feedUppercut(detector: UppercutDetector, from: number, into: UppercutMove[] = [], mirrored = false): UppercutMove[] {
  for (const [dt, wrist] of RIGHT_PATH) {
    into.push(...detector.observe(from + dt, pose({ ...arm(wrist), mirrored })));
  }
  return into;
}

/** Feed a left uppercut; returns the moves it fired. */
function feedLeftUppercut(detector: UppercutDetector, from: number, into: UppercutMove[] = [], mirrored = false): UppercutMove[] {
  for (const [dt, wrist] of LEFT_PATH) {
    into.push(...detector.observe(from + dt, pose({ ...leftArm(wrist), mirrored })));
  }
  return into;
}

describe("UppercutDetector", () => {
  it("fires when the right fist drives up from waist height to the chin", () => {
    const detector = new UppercutDetector();
    const moves = feedUppercut(detector, 0);
    expect(moves).toHaveLength(1);
    expect(moves[0].name).toBe("uppercut_right");
    expect(moves[0].time).toBeCloseTo(0.25);
    expect(moves[0].probability).toBeGreaterThan(0.5);
    expect(detector.probabilities.right).toBeGreaterThan(0.5);
    expect(detector.holds("right")).toBe(true);
    expect(detector.holds("left")).toBe(false);
  });

  it("fires when the left fist drives up from waist height to the chin", () => {
    const detector = new UppercutDetector();
    const moves = feedLeftUppercut(detector, 0);
    expect(moves).toHaveLength(1);
    expect(moves[0].name).toBe("uppercut_left");
    expect(moves[0].time).toBeCloseTo(0.25);
    expect(moves[0].probability).toBeGreaterThan(0.5);
    expect(detector.probabilities.left).toBeGreaterThan(0.5);
    expect(detector.holds("left")).toBe(true);
    expect(detector.holds("right")).toBe(false);
  });

  it("fires the same when the camera shows the player mirrored", () => {
    for (const side of ["right", "left"] as const) {
      const detector = new UppercutDetector();
      const moves = side === "right" ? feedUppercut(detector, 0, [], true) : feedLeftUppercut(detector, 0, [], true);
      expect(moves).toHaveLength(1);
      expect(moves[0].name).toBe(side === "right" ? "uppercut_right" : "uppercut_left");
    }
  });

  it("does not fire for a right hook swinging across at shoulder height", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    const path: [number, [number, number], [number, number]][] = [
      [0, [0.55, 0.35], [0.6, 0.3]],
      [0.05, [0.45, 0.3], [0.55, 0.26]],
      [0.1, [0.25, 0.22], [0.4, 0.2]],
      [0.15, [0.0, 0.12], [0.2, 0.12]],
      [0.2, [-0.2, 0.02], [-0.1, 0.05]],
      [0.25, [-0.35, -0.05], [-0.25, 0.0]],
      [0.3, [-0.45, -0.08], [-0.35, -0.02]],
    ];
    for (const [t, wrist, elbow] of path) {
      moves.push(...detector.observe(t, pose({ wrist, elbow, leftWrist: [-0.4, 0.2] })));
    }
    expect(moves).toEqual([]);
  });

  it("does not fire for a left hook swinging across at shoulder height", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    const path: [number, [number, number], [number, number]][] = [
      [0, [-0.55, 0.35], [-0.6, 0.3]],
      [0.05, [-0.45, 0.3], [-0.55, 0.26]],
      [0.1, [-0.25, 0.22], [-0.4, 0.2]],
      [0.15, [0.0, 0.12], [-0.2, 0.12]],
      [0.2, [0.2, 0.02], [0.1, 0.05]],
      [0.25, [0.35, -0.05], [0.25, 0.0]],
      [0.3, [0.45, -0.08], [0.35, -0.02]],
    ];
    for (const [t, leftWrist, leftElbow] of path) {
      moves.push(...detector.observe(t, pose({ wrist: [0.4, 0.5], leftWrist, leftElbow })));
    }
    expect(moves).toEqual([]);
  });

  it("does not fire for a right hook thrown mostly forwards: the elbow rises with the fist", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    const path: [number, [number, number], [number, number]][] = [
      [0, [0.35, 0.42], [0.4, 0.25]],
      [0.05, [0.35, 0.42], [0.4, 0.25]],
      [0.1, [0.34, 0.42], [0.39, 0.24]],
      [0.15, [0.32, 0.36], [0.37, 0.21]],
      [0.2, [0.28, 0.2], [0.33, 0.15]],
      [0.25, [0.2, -0.02], [0.26, 0.08]],
      [0.3, [0.15, -0.1], [0.23, 0.04]],
    ];
    for (const [t, wrist, elbow] of path) {
      moves.push(...detector.observe(t, pose({ wrist, elbow })));
    }
    expect(moves).toEqual([]);
    expect(detector.readings.right?.missing).toContain("elbowLow");
  });

  it("does not fire for a compact hook whose elbow stays low but close under the fist", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    const path: [number, [number, number], [number, number]][] = [
      [0, [0.25, 0.42], [0.32, 0.5]],
      [0.05, [0.25, 0.42], [0.32, 0.5]],
      [0.1, [0.25, 0.42], [0.32, 0.5]],
      [0.15, [0.24, 0.4], [0.3, 0.48]],
      [0.2, [0.2, 0.22], [0.26, 0.32]],
      [0.25, [0.15, 0.1], [0.2, 0.26]],
      [0.3, [0.1, 0.02], [0.15, 0.2]],
    ];
    for (const [t, wrist, elbow] of path) {
      moves.push(...detector.observe(t, pose({ wrist, elbow })));
    }
    expect(moves).toEqual([]);
    expect(detector.readings.right?.missing).toContain("elbow");
  });

  it("does not fire for a right hook that ends across the middle", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    const path: [number, [number, number], [number, number]][] = [
      [0, [0.45, 0.42], [0.5, 0.28]],
      [0.05, [0.35, 0.36], [0.4, 0.24]],
      [0.1, [0.15, 0.22], [0.2, 0.16]],
      [0.15, [-0.1, 0.08], [-0.05, 0.1]],
      [0.2, [-0.25, -0.02], [-0.15, 0.12]],
      [0.25, [-0.3, -0.08], [-0.15, 0.14]],
    ];
    for (const [t, wrist, elbow] of path) {
      moves.push(...detector.observe(t, pose({ wrist, elbow })));
    }
    expect(moves).toEqual([]);
  });

  it("does not fire for a straight or a short guard raise", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    const path: [number, [number, number]][] = [
      [0, [0.35, 0.45]],
      [0.05, [0.35, 0.45]],
      [0.1, [0.3, 0.35]],
      [0.15, [0.25, 0.25]],
      [0.2, [0.2, 0.15]],
      [0.25, [0.15, 0.1]],
    ];
    for (const [t, wrist] of path) {
      moves.push(...detector.observe(t, pose(arm(wrist))));
    }
    expect(moves).toEqual([]);
  });

  it("does not fire for a slow lift to the chin (a slight movement is not a punch)", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    // The fist does reach the chin height from low guard, but takes 0.45 s: too slow for an uppercut.
    const path: [number, [number, number]][] = [
      [0, [0.35, 0.45]],
      [0.05, [0.35, 0.45]],
      [0.15, [0.34, 0.4]],
      [0.25, [0.32, 0.32]],
      [0.35, [0.31, 0.19]],
      [0.45, [0.3, 0.05]],
    ];
    for (const [t, wrist] of path) {
      moves.push(...detector.observe(t, pose(arm(wrist))));
    }
    expect(moves).toEqual([]);
    expect(detector.readings.right?.missing).toEqual(["recent"]);
  });

  it("fires for a quick right uppercut that finishes near the middle line", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    // 30 frames per second: a 0.2 s drive from chest height up towards the chin, drifting to the middle.
    const path: [number, number][] = [
      [0.4, 0.0],
      [0.4, 0.0],
      [0.4, 0.0],
      [0.4, 0.0],
      [0.4, 0.0],
      [0.37, -0.08],
      [0.3, -0.2],
      [0.22, -0.32],
      [0.15, -0.42],
      [0.1, -0.48],
      [0.08, -0.52],
    ];
    path.forEach(([x, y], i) => {
      moves.push(...detector.observe(i / 30, pose({ wrist: [x, 0.45 + y], elbow: [x + 0.1, 0.4 + y * 0.3] })));
    });
    expect(moves).toHaveLength(1);
    expect(moves[0].name).toBe("uppercut_right");
  });

  it("shows its reading when it does not fire", () => {
    const detector = new UppercutDetector();
    const path: [number, [number, number]][] = [
      [0, [0.35, 0.45]],
      [0.05, [0.35, 0.45]],
      [0.1, [0.3, 0.35]],
      [0.15, [0.25, 0.25]],
      [0.2, [0.2, 0.15]],
      [0.25, [0.15, 0.1]],
    ];
    for (const [t, wrist] of path) {
      detector.observe(t, pose(arm(wrist)));
    }
    const reading = detector.readings.right;
    expect(reading).not.toBeNull();
    expect(reading!.side).toBe("right");
    expect(reading!.rise).toBeCloseTo(0.35);
    expect(reading!.recent).toBeCloseTo(0.15);
    expect(reading!.elbowY).toBeCloseTo(0.33);
    expect(reading!.missing).toEqual(["rise", "recent"]);
  });

  it("reads a rising left fist as a left uppercut, never a right one", () => {
    const detector = new UppercutDetector();
    const moves: UppercutMove[] = [];
    const path: [number, [number, number]][] = [
      [0, [-0.35, 0.45]],
      [0.05, [-0.35, 0.45]],
      [0.1, [-0.3, 0.3]],
      [0.15, [-0.25, 0.1]],
      [0.2, [-0.2, -0.1]],
      [0.25, [-0.15, -0.25]],
      [0.3, [-0.15, -0.25]],
    ];
    for (const [t, leftWrist] of path) {
      moves.push(...detector.observe(t, pose({ wrist: [0.35, 0.45], leftWrist })));
    }
    expect(moves).toHaveLength(1);
    expect(moves[0].name).toBe("uppercut_left");
  });

  it("does not guess when a wrist is hidden", () => {
    const right = new UppercutDetector();
    const rightMoves: UppercutMove[] = [];
    for (const [t, wrist] of RIGHT_PATH) {
      rightMoves.push(...right.observe(t, pose({ ...arm(wrist), wristScore: 0.05 })));
    }
    expect(rightMoves).toEqual([]);
    expect(right.probabilities.right).toBe(0);
    expect(right.readings.right).toBeNull();

    const left = new UppercutDetector();
    const leftMoves: UppercutMove[] = [];
    for (const [t, wrist] of LEFT_PATH) {
      leftMoves.push(...left.observe(t, pose({ ...leftArm(wrist), leftWristScore: 0.05 })));
    }
    expect(leftMoves).toEqual([]);
    expect(left.probabilities.left).toBe(0);
    expect(left.readings.left).toBeNull();
  });

  it("fires once per uppercut, and again after the fist comes down for a new one", () => {
    const detector = new UppercutDetector();
    const moves = feedUppercut(detector, 0);
    // Hold the fist up: no second uppercut while it stays up.
    for (const t of [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7]) {
      moves.push(...detector.observe(t, pose(arm([0.15, -0.25]))));
    }
    expect(moves).toHaveLength(1);
    // Bring the fist back down and drive it up again.
    for (const t of [0.75, 0.8, 0.85]) {
      moves.push(...detector.observe(t, pose(arm([0.35, 0.45]))));
    }
    feedUppercut(detector, 0.9, moves);
    expect(moves).toHaveLength(2);
    expect(moves[1].time - moves[0].time).toBeGreaterThanOrEqual(0.5);
  });

  it("holds the classifier's punches back briefly on the side that fired", () => {
    const detector = new UppercutDetector();
    feedLeftUppercut(detector, 0);
    expect(detector.holds("left")).toBe(true);
    expect(detector.holds("right")).toBe(false);
    detector.observe(0.65, pose(leftArm([-0.35, 0.45])));
    expect(detector.holds("left")).toBe(false);
  });

  it("forgets the lifts on reset", () => {
    const detector = new UppercutDetector();
    feedUppercut(detector, 0);
    feedLeftUppercut(detector, 0);
    detector.reset();
    expect(detector.probabilities.right).toBe(0);
    expect(detector.probabilities.left).toBe(0);
    expect(detector.holds("right")).toBe(false);
    expect(detector.holds("left")).toBe(false);
    expect(detector.readings.right).toBeNull();
    expect(detector.readings.left).toBeNull();
    // A single high frame after the reset cannot be an uppercut: no low point is known.
    expect(detector.observe(0.4, pose(arm([0.15, -0.25])))).toEqual([]);
  });
});
