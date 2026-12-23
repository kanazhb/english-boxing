// Find uppercuts straight from the body pose, beside the trained move
// classifier. The classifier learned the punches from a handful of recordings
// and rates this player's uppercuts low (well under the 0.5 which fires a
// move), while the drive is plain in the key points: the fist comes up from
// chest/waist height to around the chin, rising mostly straight up with the
// elbow staying low. A hook swings across the middle and lifts the elbow with
// the fist, and a straight only reaches out towards the camera, so neither
// drives the fist past the shoulder with the elbow still down like this.
//
// The same rule runs on both sides (left and right, independently).
// The drive has to be a real punch: the wrist must cover the height quickly
// (over the last `lookBack` seconds), so that a slight or slow movement (a
// guard raise, shifting about) does not fire it.
//
// Coordinates are pixels of the camera frame (not mirrored), y grows down.
// Key points (COCO-17): shoulders 5/6, elbows 7/8, wrists 9/10, hips 11/12.

export type UppercutSide = "left" | "right";
export type UppercutName = "uppercut_left" | "uppercut_right";
export type UppercutCondition = "low" | "high" | "rise" | "straight" | "across" | "elbow" | "elbowLow" | "recent";

/** What the rule reads on every frame for one side, so that a miss on the pose test can be diagnosed. */
export interface UppercutReading {
  /** When the reading was taken, on the clock of the vision (seconds). */
  time: number;
  /** Which fist this reading is about. */
  side: UppercutSide;
  /** The lowest the wrist was in the window, in torso lengths below the shoulders. */
  lowY: number;
  /** The wrist now, in torso lengths below the shoulders (negative: above). */
  topY: number;
  /** How far the wrist climbed from its low point (torso lengths). */
  rise: number;
  /** How far sideways it travelled meanwhile (torso lengths). */
  sideways: number;
  /** How far above the elbow the wrist is now (torso lengths). */
  elbowGap: number;
  /** The elbow now, in torso lengths below the shoulders (negative: above); an uppercut keeps it low. */
  elbowY: number;
  /** The wrist from the middle of the shoulders towards the player's own side (negative: across the middle). */
  across: number;
  /** How much the wrist rose over the last `lookBack` seconds (torso lengths). */
  recent: number;
  /** The conditions not met right now; empty when the uppercut fires. */
  missing: UppercutCondition[];
}

export interface UppercutReadings {
  left: UppercutReading | null;
  right: UppercutReading | null;
}

export interface UppercutMove {
  time: number;
  name: UppercutName;
  probability: number;
  /** Which side of the vision saw it: the trained model or this rule. */
  source: "rule";
  /** The values of the rule when it fired, for tuning the thresholds on the pose test. */
  detail: string;
}

interface Sample {
  t: number;
  /** The wrist on the player's own side of the middle of the shoulders, in torso lengths. */
  x: number;
  /** The wrist below the middle of the shoulders, in torso lengths (negative: above). */
  y: number;
  /** The elbow below the middle of the shoulders, in torso lengths. */
  elbowY: number;
}

interface SideState {
  history: Sample[];
  lastFire: number;
  lastConfidence: number;
  probability: number;
  holding: boolean;
}

const SIDES: readonly UppercutSide[] = ["left", "right"];
const KEYPOINTS: Record<UppercutSide, { shoulder: number; other: number; elbow: number; wrist: number }> = {
  left: { shoulder: 5, other: 6, elbow: 7, wrist: 9 },
  right: { shoulder: 6, other: 5, elbow: 8, wrist: 10 },
};
const NAMES: Record<UppercutSide, UppercutName> = { left: "uppercut_left", right: "uppercut_right" };

export class UppercutDetector {
  /** Confidence a key point needs to count. */
  minScore = 0.2;
  /** Before the drive the wrist has to be at least this low (torso lengths below the shoulders). */
  lowY = 0.2;
  /** At the top the wrist has to come up to about the shoulder line (at most this far below it). */
  highY = 0.12;
  /** How far the wrist has to rise from its low point, in torso lengths. */
  rise = 0.38;
  /** The rise must be at least this many times the sideways travel (a hook swings sideways). */
  straightness = 1.35;
  /** At the top the fist must not have crossed the middle line further than this towards the other side (a hook finishes across). */
  across = 0.15;
  /** At the top the fist is at least this far above the elbow, in torso lengths: a hook lifts the elbow with it, leaving the fist barely above it. */
  elbowGap = 0.22;
  /** At the top the elbow must still be at least this far below the shoulder line (torso lengths): a hook raises the elbow to the shoulder. */
  elbowLow = 0.12;
  /** How far back the low point is looked for, in seconds. */
  window = 0.5;
  /** The low point is looked for no closer to now than this, in seconds. */
  tail = 0.05;
  /** How far back the recent motion is checked, in seconds. */
  lookBack = 0.1;
  /** How much the wrist must have risen over that moment, in torso lengths: a punch is quick, while a slight or slow lift is not. */
  recentRise = 0.18;
  /** Minimum time between two uppercuts, in seconds. */
  cooldown = 0.5;
  /** How long the confidence stays up after firing, for the pose test bar, in seconds. */
  hold = 0.25;
  /** How long the classifier's same-side strikes are held back after an uppercut, in seconds. */
  suppress = 0.3;

  /** The rule's live reading per side, for tuning on the pose test; null when no pose is seen. */
  readonly readings: UppercutReadings = { left: null, right: null };

  private readonly sides: Record<UppercutSide, SideState> = {
    left: { history: [], lastFire: Number.NEGATIVE_INFINITY, lastConfidence: 0, probability: 0, holding: false },
    right: { history: [], lastFire: Number.NEGATIVE_INFINITY, lastConfidence: 0, probability: 0, holding: false },
  };

  /** Live confidence of an uppercut on each side now (0..1), for the pose test bars. */
  get probabilities(): Record<UppercutSide, number> {
    return { left: this.sides.left.probability, right: this.sides.right.probability };
  }

  /** Whether the classifier's strikes on that side should be held back right now. */
  holds(side: UppercutSide): boolean {
    return this.sides[side].holding;
  }

  reset(): void {
    for (const side of SIDES) {
      const s = this.sides[side];
      s.history = [];
      s.lastFire = Number.NEGATIVE_INFINITY;
      s.lastConfidence = 0;
      s.probability = 0;
      s.holding = false;
      this.readings[side] = null;
    }
  }

  /** Observe the pose (17 key points as x, y, score) at the time t; give the uppercuts which fire now. */
  observe(t: number, pose: ArrayLike<number>): UppercutMove[] {
    const moves: UppercutMove[] = [];
    for (const side of SIDES) {
      const move = this.observeSide(side, t, pose);
      if (move !== null) {
        moves.push(move);
      }
    }
    return moves;
  }

  /** The wrist height at the time `at`, interpolated between the samples around it; null if the history does not reach it. */
  private yAt(history: readonly Sample[], at: number): number | null {
    let before: Sample | null = null;
    let after: Sample | null = null;
    for (const s of history) {
      if (s.t <= at) {
        before = s;
      } else {
        after = s;
        break;
      }
    }
    if (before === null) {
      return null;
    }
    if (after === null) {
      return before.t === at ? before.y : null;
    }
    const span = after.t - before.t;
    const w = span > 0 ? (at - before.t) / span : 0;
    return before.y + (after.y - before.y) * w;
  }

  private observeSide(side: UppercutSide, t: number, pose: ArrayLike<number>): UppercutMove | null {
    const state = this.sides[side];
    const at = (i: number) => ({ x: pose[i * 3], y: pose[i * 3 + 1], score: pose[i * 3 + 2] });
    const k = KEYPOINTS[side];
    const shoulder = at(k.shoulder);
    const other = at(k.other);
    const hipL = at(11);
    const hipR = at(12);
    const elbow = at(k.elbow);
    const wrist = at(k.wrist);
    state.holding = t - state.lastFire <= this.suppress;
    state.probability = t - state.lastFire <= this.hold ? state.lastConfidence : 0;

    if (
      shoulder.score < this.minScore ||
      other.score < this.minScore ||
      hipL.score < this.minScore ||
      hipR.score < this.minScore ||
      elbow.score < this.minScore ||
      wrist.score < this.minScore
    ) {
      state.history = [];
      this.readings[side] = null;
      return null;
    }
    const shoulderX = (shoulder.x + other.x) / 2;
    const shoulderY = (shoulder.y + other.y) / 2;
    const torso = Math.hypot(shoulderX - (hipL.x + hipR.x) / 2, shoulderY - (hipL.y + hipR.y) / 2);
    if (!(torso > 1)) {
      state.history = [];
      this.readings[side] = null;
      return null;
    }
    // NOTE: Read the wrist towards the player's own side whichever way the camera shows them (facing it or mirrored).
    const outward = shoulder.x >= shoulderX ? 1 : -1;
    const current: Sample = {
      t,
      x: ((wrist.x - shoulderX) * outward) / torso,
      y: (wrist.y - shoulderY) / torso,
      elbowY: (elbow.y - shoulderY) / torso,
    };

    let low: Sample | null = null;
    for (const s of state.history) {
      if (s.t >= t - this.window && s.t <= t - this.tail && (low === null || s.y > low.y)) {
        low = s;
      }
    }
    // NOTE: At a high frame rate the last frame may be closer than `tail`; use it rather than no low point at all.
    if (low === null) {
      for (const s of state.history) {
        if (s.t >= t - this.window) {
          low = s;
        }
      }
    }
    // NOTE: Interpolated, so that a low frame rate does not under-read the speed of the drive.
    const recentY = this.yAt(state.history, t - this.lookBack);
    state.history.push(current);
    state.history = state.history.filter((s) => s.t >= t - this.window);

    if (low === null) {
      this.readings[side] = null;
      return null;
    }
    const rise = low.y - current.y;
    const sideways = Math.abs(current.x - low.x);
    const elbowGap = current.elbowY - current.y;
    const recentRise = recentY === null ? 0 : recentY - current.y;
    const up = Math.max(0, Math.min(1, rise / this.rise));
    const straight = rise > 0 ? Math.max(0, Math.min(1, 1 - sideways / (rise * this.straightness))) : 0;
    const lifted = Math.max(0, Math.min(1, elbowGap / this.elbowGap));
    const fast = Math.max(0, Math.min(1, recentRise / this.recentRise));
    state.probability = Math.max(state.probability, Math.min(0.49, up * straight * lifted * fast * 0.49));

    const checks: [UppercutCondition, boolean][] = [
      ["low", low.y >= this.lowY],
      ["high", current.y <= this.highY],
      ["rise", rise >= this.rise],
      ["straight", rise >= this.straightness * sideways],
      ["across", current.x >= -this.across],
      ["elbow", elbowGap >= this.elbowGap],
      ["elbowLow", current.elbowY >= this.elbowLow],
      ["recent", recentY !== null && recentRise >= this.recentRise],
    ];
    const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);
    this.readings[side] = {
      time: t,
      side,
      lowY: low.y,
      topY: current.y,
      rise,
      sideways,
      elbowGap,
      elbowY: current.elbowY,
      across: current.x,
      recent: recentRise,
      missing,
    };

    if (missing.length > 0) {
      return null;
    }
    const confidence = Math.min(0.95, 0.55 + (rise - this.rise) * 0.5);
    state.probability = Math.max(state.probability, confidence);
    if (t - state.lastFire < this.cooldown) {
      return null;
    }
    state.lastFire = t;
    state.lastConfidence = confidence;
    state.holding = true;
    const detail = `起${low.y.toFixed(2)} 顶${current.y.toFixed(2)} 升${rise.toFixed(2)} 横${sideways.toFixed(2)} 肘${elbowGap.toFixed(2)} 垂${current.elbowY.toFixed(2)} 位${current.x.toFixed(2)} 近${recentRise.toFixed(2)}`;
    return { time: t, name: NAMES[side], probability: confidence, source: "rule", detail };
  }
}
