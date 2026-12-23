// The messages between the game and the vision worker.

import type { UppercutReadings } from "./uppercut";

export type ToWorker =
  | { type: "init"; base: string; origin: number }
  /** The camera itself, frame by frame, where the browser can hand it to a worker. */
  | { type: "stream"; frames: ReadableStream<VideoFrame> }
  | { type: "frame"; image: VideoFrame | ImageBitmap; timestamp: number }
  | { type: "reset" }
  /** Whether the player points at the buttons (the menus): then YOLOX finds the head and the hands instead of the pose. */
  | { type: "pointing"; on: boolean };

/** One move the vision saw: from the trained classifier ("model") or from a rule on the key points ("rule"). */
export interface VisionMove {
  time: number;
  name: string;
  probability: number;
  /** Where the move came from; left out by the classifier's own moves. */
  source?: "model" | "rule";
  /** What the rule read when it fired (for tuning on the pose test). */
  detail?: string;
}

export interface PoseMessage {
  type: "pose";
  timestamp: number;
  width: number;
  height: number;
  /** 17 key points as x, y, score in pixels of the frame (not mirrored), or null if nobody is seen (and while pointing). */
  keypoints: number[] | null;
  moves: VisionMove[];
  /** The classifier's probability of each of the four punches right now (punch name -> 0..1), for the pose test; null while pointing or when nobody is seen. */
  scores?: Record<string, number> | null;
  /** The uppercut rule's live readings (left and right), for tuning on the pose test; null while pointing or when nobody is seen. */
  uppercut?: UppercutReadings | null;
  /** While pointing: the heads and the hands of YOLOX, each as x0, y0, x1, y1, score in pixels of the frame; else null. */
  heads: number[] | null;
  hands: number[] | null;
  milliseconds: number;
  tracking: boolean;
}

export type FromWorker =
  | { type: "status"; text: string }
  | { type: "ready"; threads: number; backend: "webgpu" | "wasm" }
  | { type: "want" }
  | PoseMessage
  | { type: "error"; text: string };
