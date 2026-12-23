// The pose test: the camera watches the player and counts which of the four
// punches it recognises, so that they can check their moves (e.g. an uppercut
// that the model does not pick up) before a fight.

import { PUNCHES, type Punch } from "../kana/quiz";

/** A move as the camera saw it. */
export interface TestedMove {
  name: string;
  probability: number;
  /** Where the move came from, when known: the trained classifier or a rule on the key points. */
  source?: "model" | "rule";
  /** What the rule read when it fired. */
  detail?: string;
}

export interface PoseTestHit {
  punch: Punch;
  probability: number;
  /** When it was seen, on the game clock (seconds). */
  at: number;
  /** Where the move came from, when known. */
  source?: "model" | "rule";
  /** What the rule read when it fired. */
  detail?: string;
}

export interface PoseTestOther {
  name: string;
  at: number;
}

export class PoseTest {
  /** How many times each punch was recognised. */
  readonly counts: Record<Punch, number> = { hook_left: 0, hook_right: 0, uppercut_left: 0, uppercut_right: 0 };
  last: PoseTestHit | null = null;
  /** The last move which was not one of the four punches (a straight, a kick, a dodge…). */
  lastOther: PoseTestOther | null = null;

  /** A move the camera saw at the time `at`; the punch it was, if it is one of the four. */
  move(move: TestedMove, at: number): Punch | null {
    if (move.name === "none") {
      return null;
    }
    const punch = PUNCHES.find((p) => p === move.name);
    if (punch !== undefined) {
      this.counts[punch]++;
      this.last = {
        punch,
        probability: move.probability,
        at,
        ...(move.source !== undefined ? { source: move.source } : {}),
        ...(move.detail !== undefined ? { detail: move.detail } : {}),
      };
      return punch;
    }
    this.lastOther = { name: move.name, at };
    return null;
  }

  reset(): void {
    for (const punch of PUNCHES) {
      this.counts[punch] = 0;
    }
    this.last = null;
    this.lastOther = null;
  }
}

/** The moves which are not one of the four answer punches, named for the player. */
export const MOVE_NAMES: Record<string, string> = {
  straight_left: "左直拳",
  straight_right: "右直拳",
  kick_left: "左脚踢",
  kick_right: "右脚踢",
  duck: "下躲",
  jump: "跳",
  slip_left: "左闪",
  slip_right: "右闪",
  cover: "护头",
};
