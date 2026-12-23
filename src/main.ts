// Kana Boxing: the screens (the sessions, the levels, the fight and its
// result), the camera panel, and the loop which drives the arena.

import "./style.css";
import { levelsOf, type Level, type Script } from "./kana/data";
import { PUNCH_LABELS, PUNCHES, type Punch } from "./kana/quiz";
import { Arena } from "./game/arena";
import { Sound } from "./game/audio";
import { OPPONENTS, PLAYER_LOOKS, opponentOf } from "./game/characters";
import { Fight, escapeHtml, type FightResult } from "./game/fight";
import { MOVE_NAMES, PoseTest } from "./game/poseTest";
import { Sessions, recordWin, type Session } from "./storage";
import { VisionClient, now, type Move } from "./vision/client";
import { HandPointer, StickyTargets, type Point, type Reach } from "./vision/pointer";

const sessions = new Sessions();
const sound = new Sound();
const vision = new VisionClient();
const arena = new Arena(document.getElementById("stage")!, PLAYER_LOOKS, OPPONENTS[0].looks);
const screen = document.getElementById("screen")!;
const panel = document.getElementById("camera-panel") as HTMLCanvasElement;

let session: Session | null = null;
let fight: Fight | null = null;
let lastMove: { move: Move; at: number } | null = null;
/** The pose test screen, while it is open. */
let poseTest: PoseTest | null = null;
let poseTestFrom: "title" | "levels" = "title";

const levelCache: Record<Script, Level[]> = { hiragana: levelsOf("hiragana"), katakana: levelsOf("katakana") };

vision.onMove = (move) => {
  const at = now();
  lastMove = { move, at };
  poseTest?.move(move, at);
  fight?.move(move);
};
vision.onStatus = () => {
  document.querySelectorAll<HTMLElement>(".vision-status").forEach((el) => (el.textContent = visionText()));
};

function visionText(): string {
  if (vision.state === "running") {
    const on = vision.backend === "webgpu" ? "GPU" : "CPU";
    return vision.seesPlayer ? `摄像头：看到你了 · ${vision.rate.toFixed(0)} 帧/秒（${on}）` : "摄像头：站到镜头前，全身入画";
  }
  return vision.status || "摄像头未开启";
}

window.addEventListener("pointerdown", () => sound.unlock());
window.addEventListener("keydown", () => sound.unlock());

/** The countdown to the next level on the result screen, if any. */
let autoNext = 0;
const AUTO_NEXT_SECONDS = 15;

/** Show a screen; with backdrop, over the picture of the arena instead of the 3D one. */
function show(html: string, backdrop = false): void {
  clearInterval(autoNext);
  document.body.classList.remove("pose-test-open");
  screen.innerHTML = html;
  screen.classList.add("visible");
  document.body.classList.toggle("backdrop", backdrop);
}

function hide(): void {
  clearInterval(autoNext);
  document.body.classList.remove("backdrop");
  screen.classList.remove("visible");
  screen.innerHTML = "";
}

function on(selector: string, event: string, handler: (el: HTMLElement, e: Event) => void): void {
  screen.querySelectorAll<HTMLElement>(selector).forEach((el) => el.addEventListener(event, (e) => handler(el, e)));
}

// ---------------------------------------------------------------- the title

function titleScreen(): void {
  arena.setCamera("menu");
  const last = sessions.last();
  show(`
    <div class="title-screen">
      <h1>🥊 英语拳击</h1>
      <div class="menu">
        ${last ? `<button class="primary continue">继续：${escapeHtml(last.name)}</button>` : ""}
        <button class="${last ? "" : "primary"} sessions">${last ? "存档" : "开始"}</button>
        <button class="pose-test-open">🎯 姿势测试</button>
      </div>
      <p class="small">看英文单词，出拳选出正确的中文意思。摄像头画面只留在你自己的电脑上。</p>
    </div>`);
  on(".continue", "click", () => openSession(last!));
  on(".sessions", "click", () => sessionsScreen());
  on(".pose-test-open", "click", () => openPoseTest("title"));
}

function sessionsScreen(): void {
  const list = sessions.list();
  const rows = list
    .map((s) => {
      const h = s.tracks.hiragana;
      const k = s.tracks.katakana;
      return `
      <div class="session-row" data-id="${s.id}">
        <button class="open">
          <b>${escapeHtml(s.name)}</b>
          <span>常用基础 ${h.opened}/${levelCache.hiragana.length} · 进阶常用 ${k.opened}/${levelCache.katakana.length} · 胜场 ${s.totals.wins}</span>
          <small>${new Date(s.updated).toLocaleString()}</small>
        </button>
        <button class="delete" title="删除">🗑</button>
      </div>`;
    })
    .join("");
  show(`
    <div class="panel-screen">
      <h2>存档</h2>
      <form class="new-session">
        <input name="name" maxlength="24" placeholder="给你的拳手起个名字" autocomplete="off" />
        <button class="primary" type="submit">新建存档</button>
      </form>
      <div class="session-list">${rows || '<p class="small">还没有存档：在上面给拳手起个名字。</p>'}</div>
      <button class="back">返回</button>
    </div>`);
  screen.querySelector<HTMLInputElement>("input")!.focus();
  on(".new-session", "submit", (form, e) => {
    e.preventDefault();
    const name = (form.querySelector("input") as HTMLInputElement).value;
    openSession(sessions.create(name || "拳手"));
  });
  on(".session-row .open", "click", (el) => openSession(sessions.get(el.parentElement!.dataset.id!)!));
  on(".session-row .delete", "click", (el) => {
    const s = sessions.get(el.parentElement!.dataset.id!)!;
    if (confirm(`删除「${s.name}」的存档和全部进度？`)) {
      sessions.delete(s.id);
      sessionsScreen();
    }
  });
  on(".back", "click", () => titleScreen());
}

function openSession(s: Session): void {
  session = s;
  sessions.touch(s);
  levelsScreen();
}

// ---------------------------------------------------------------- the levels

/** Fill the camera picker when more than one camera is available (e.g. an iPhone as webcam). */
async function populateCameraPicker(): Promise<void> {
  const wrap = document.querySelector<HTMLElement>(".camera-picker");
  const select = document.querySelector<HTMLSelectElement>("#camera-select");
  if (!wrap || !select) return;
  const cameras = await vision.listCameras();
  if (cameras.length < 2) {
    // Before camera permission is granted the browser may report only one
    // device; keep retrying for a few seconds until the full list appears.
    const tries = Number(select.dataset.tries ?? 0);
    if (tries < 12) {
      select.dataset.tries = String(tries + 1);
      window.setTimeout(() => {
        if (document.querySelector("#camera-select")) void populateCameraPicker();
      }, 700);
    }
    return;
  }
  select.dataset.tries = "0";
  // Do not rebuild the list while the player is using the dropdown, and
  // skip rebuilds when nothing changed (devicechange can fire often).
  if (document.activeElement === select) return;
  const signature = cameras.map((c) => c.deviceId).join("|") + "#" + vision.deviceId;
  if (select.dataset.signature === signature && !wrap.hidden) return;
  select.dataset.signature = signature;
  const current = vision.deviceId || cameras[0].deviceId;
  select.innerHTML = cameras
    .map((c, i) => `<option value="${escapeHtml(c.deviceId)}" ${c.deviceId === current ? "selected" : ""}>${escapeHtml(c.label || `摄像头 ${i + 1}`)}</option>`)
    .join("");
  wrap.hidden = false;
  // Cameras can appear later (e.g. iPhone Continuity Camera waking up):
  // refresh the list whenever the set of devices changes.
  navigator.mediaDevices.ondevicechange = () => {
    if (document.querySelector("#camera-select")) void populateCameraPicker();
  };
  select.onchange = () => {
    void vision.switchCamera(select.value).then(() => populateCameraPicker());
  };
}

function levelsScreen(): void {
  const s = session!;
  arena.setCamera("menu");
  const levels = levelCache[s.script];
  const track = s.tracks[s.script];
  if (s.input === "camera") {
    void vision.start();
  }
  const cards = levels
    .map((level, i) => {
      const open = i < track.opened;
      const stars = track.stars[level.id] ?? 0;
      const next = open && stars === 0;
      const opponent = opponentOf(i);
      const sample = level.kana.slice(0, 3).map((k) => k.glyph).join(" · ");
      return `
      <button class="level ${open ? "open" : "locked"} ${next ? "next" : ""}" data-index="${i}" ${open ? "" : "disabled"}>
        <span class="number">${i + 1}</span>
        <span class="sample">${open ? sample : "🔒"}</span>
        <span class="title">${escapeHtml(level.title)}</span>
        <span class="vs">对手 ${escapeHtml(opponent.looks.name)}</span>
        <span class="stars">${open ? "★".repeat(stars) + "☆".repeat(3 - stars) : "打赢第 " + i + " 关解锁"}</span>
      </button>`;
    })
    .join("");
  show(`
    <div class="panel-screen wide levels-screen">
      <div class="levels-head">
        <h2>${escapeHtml(s.name)}</h2>
        <div class="tabs">
          <button class="tab ${s.script === "hiragana" ? "active" : ""}" data-script="hiragana">常用基础</button>
          <button class="tab ${s.script === "katakana" ? "active" : ""}" data-script="katakana">进阶常用</button>
        </div>
        <div class="tabs input">
          <button class="tab ${s.input === "camera" ? "active" : ""}" data-input="camera">📷 摄像头出拳</button>
          <button class="tab ${s.input === "keys" ? "active" : ""}" data-input="keys">⌨ 键盘 / 点击</button>
        </div>
      </div>
      <p class="how">${
        s.input === "camera"
          ? `站在离摄像头 2.5–3 米处，全身入画。用<b>左手</b>或<b>右手</b>打<b>摆拳</b>或<b>上勾拳</b>：每一拳选一个中文意思。 <span class="vision-status">${escapeHtml(visionText())}</span>`
          : "Q = 左摆拳，E = 右摆拳，A = 左上勾拳，D = 右上勾拳（也可以按 1–4，或直接点中文意思）。"
      } 当前每题时限 <b>${s.timing[s.input].limit.toFixed(1)} 秒</b>，会根据你的速度自动调整。</p>
      ${s.input === "camera" ? `<p class="pose-test-row"><button class="pose-test-open">🎯 先测测姿势（看四个动作能不能被识别）</button></p>` : ""}
      ${s.input === "camera" ? `<p class="camera-picker" hidden><label>选择摄像头 <select id="camera-select"></select></label></p>` : ""}
      <div class="levels">${cards}</div>
      <button class="back">存档</button>
    </div>`, true);
  on(".tab[data-script]", "click", (el) => {
    s.script = el.dataset.script as Script;
    sessions.touch(s);
    levelsScreen();
  });
  on(".tab[data-input]", "click", (el) => {
    s.input = el.dataset.input as Session["input"];
    sessions.touch(s);
    if (s.input === "keys") {
      vision.stop();
    }
    levelsScreen();
  });
  if (s.input === "camera") {
    void populateCameraPicker();
  }
  on(".pose-test-open", "click", () => openPoseTest("levels"));
  on(".level.open", "click", (el) => startFight(Number(el.dataset.index)));
  on(".back", "click", () => {
    vision.stop();
    sessionsScreen();
  });
}

// ---------------------------------------------------------------- the fight

function startFight(index: number): void {
  const s = session!;
  const levels = levelCache[s.script];
  const opponent = opponentOf(index);
  hide();
  arena.setOpponent(opponent.looks);
  vision.reset();
  fight = new Fight(
    arena,
    sound,
    s,
    s.script,
    levels,
    index,
    opponent,
    () => sessions.touch(s),
    (result) => endFight(index, result),
    () => leaveFight(),
  );
  fight.start();
}

function leaveFight(): void {
  fight?.dispose();
  fight = null;
  arena.player.resetPose();
  arena.opponent.resetPose();
  levelsScreen();
}

function endFight(index: number, result: FightResult): void {
  const s = session!;
  const levels = levelCache[s.script];
  fight?.dispose();
  fight = null;
  s.totals.fights++;
  let opened = false;
  if (result.won) {
    s.totals.wins++;
    opened = recordWin(s, s.script, index, levels[index].id, result.stars, levels.length);
  }
  sessions.touch(s);
  const hasNext = result.won && index + 1 < levels.length;
  show(`
    <div class="panel-screen result ${result.won ? "won" : "lost"}">
      <h2>${result.won ? "你赢了！" : "你输了"}</h2>
      ${result.won ? `<div class="big-stars">${"★".repeat(result.stars)}${"☆".repeat(3 - result.stars)}</div>` : ""}
      <p>命中 ${result.hits} · 失误 ${result.misses} · 最高连击 ${result.bestCombo}</p>
      ${opened ? `<p class="unlocked">第 ${index + 2} 关已解锁：${escapeHtml(levels[index + 1].title)}</p>` : ""}
      ${!result.won ? "<p>答错的单词之后会更常出现。爬起来，再来一局！</p>" : ""}
      <div class="menu">
        ${hasNext ? `<button class="primary next">下一关 <span class="countdown">(${AUTO_NEXT_SECONDS})</span></button>` : ""}
        <button class="${hasNext ? "" : "primary"} again">${result.won ? "再打一次" : "复仇战"}</button>
        <button class="levels-button">选关</button>
      </div>
    </div>`);
  on(".next", "click", () => startFight(index + 1));
  on(".again", "click", () => startFight(index));
  if (hasNext) {
    // NOTE: On to the next level by itself, so that the player can keep their fists up.
    let left = AUTO_NEXT_SECONDS;
    autoNext = window.setInterval(() => {
      left--;
      const countdown = screen.querySelector(".countdown");
      if (countdown !== null) {
        countdown.textContent = `(${left})`;
      }
      if (left <= 0) {
        startFight(index + 1);
      }
    }, 1000);
  }
  on(".levels-button", "click", () => {
    arena.player.resetPose();
    arena.opponent.resetPose();
    levelsScreen();
  });
}

// ---------------------------------------------------------------- the pose test

// NOTE: A place to try the four punches before a fight: the camera runs, the
// cards show what the move classifier recognises (and its live probability for
// each punch), and each recognised punch is counted.

function openPoseTest(from: "title" | "levels"): void {
  poseTestFrom = from;
  poseTestScreen();
}

/** Short names of the uppercut rule's checks, for its live reading on the pose test. */
const UPPERCUT_CHECK_NAMES: Record<string, string> = {
  low: "起点不够低",
  high: "终点不够高",
  rise: "上升不够",
  straight: "横向偏得多",
  across: "越过了中线",
  elbow: "拳离肘太近",
  elbowLow: "肘抬太高",
  recent: "末段不够快",
};

function poseTestScreen(): void {
  arena.setCamera("menu");
  poseTest = new PoseTest();
  void vision.start();
  vision.reset();
  const cards = PUNCHES.map(
    (p) => `
      <div class="pose-card ${p}" data-punch="${p}">
        <span class="glove ${p.endsWith("left") ? "l" : "r"} ${p.startsWith("hook") ? "hook" : "upper"}"></span>
        <span class="punch">${PUNCH_LABELS[p]}</span>
        <span class="count"><b>0</b> 次</span>
        <div class="prob"><div class="prob-fill"></div></div>
        <span class="prob-text">0%</span>
      </div>`,
  ).join("");
  show(`
    <div class="panel-screen wide pose-test">
      <h2>姿势测试</h2>
      <p class="how">站在离摄像头 2.5–3 米处，全身入画。依次打 <b>左摆拳、右摆拳、左上勾拳、右上勾拳</b>：识别到的动作会点亮对应卡片并计数；进度条是模型此刻对每个动作的实时把握（过中线才会触发）。底部两行读数实时显示左右上勾拳规则的判定。 <span class="vision-status">${escapeHtml(visionText())}</span></p>
      <div class="pose-cards">${cards}</div>
      <p class="pose-last">站在镜头前，打一拳试试…</p>
      <p class="pose-debug" data-side="left">左上勾拳规则读数：—</p>
      <p class="pose-debug" data-side="right">右上勾拳规则读数：—</p>
      <div class="menu pose-actions">
        <button class="reset">重新计数</button>
        <button class="back">返回</button>
      </div>
    </div>`);
  document.body.classList.add("pose-test-open");
  on(".pose-test .reset", "click", () => {
    poseTest?.reset();
    updatePoseTest();
  });
  on(".pose-test .back", "click", () => closePoseTest());
  updatePoseTest();
}

function closePoseTest(): void {
  document.body.classList.remove("pose-test-open");
  poseTest = null;
  if (poseTestFrom === "levels" && session !== null) {
    levelsScreen();
  } else {
    vision.stop();
    titleScreen();
  }
}

/** Refresh the pose test cards from the vision state; called every frame while it is open. */
function updatePoseTest(): void {
  const test = poseTest;
  const root = screen.querySelector<HTMLElement>(".pose-test");
  if (test === null || root === null) {
    return;
  }
  const t = now();
  const scores = vision.latest?.scores ?? null;
  for (const punch of PUNCHES) {
    const card = root.querySelector<HTMLElement>(`.pose-card[data-punch="${punch}"]`);
    if (card === null) {
      continue;
    }
    const p = Math.max(0, Math.min(1, scores?.[punch] ?? 0));
    const percent = Math.round(p * 100);
    const text = `${percent}%`;
    const probText = card.querySelector<HTMLElement>(".prob-text")!;
    if (probText.textContent !== text) {
      card.querySelector<HTMLElement>(".prob-fill")!.style.width = `${percent}%`;
      probText.textContent = text;
    }
    card.classList.toggle("ready", p >= 0.5);
    card.classList.toggle("hit", test.last !== null && test.last.punch === punch && t - test.last.at < 0.9);
    const count = card.querySelector<HTMLElement>(".count b")!;
    const countText = String(test.counts[punch]);
    if (count.textContent !== countText) {
      count.textContent = countText;
    }
  }
  const status = root.querySelector<HTMLElement>(".vision-status");
  if (status !== null) {
    const text = visionText();
    if (status.textContent !== text) {
      status.textContent = text;
    }
  }
  const last = root.querySelector<HTMLElement>(".pose-last");
  if (last !== null) {
    let text = "站在镜头前，打一拳试试…";
    let kind = "";
    if (test.last !== null && t - test.last.at < 8) {
      const how = test.last.source === "rule" ? ` · 规则 ${test.last.detail ?? ""}`.trimEnd() : test.last.source === "model" ? " · 模型" : "";
      text = `识别到：${PUNCH_LABELS[test.last.punch]}（概率 ${test.last.probability.toFixed(2)}${how}）`;
      kind = "hit";
    } else if (test.lastOther !== null && t - test.lastOther.at < 2.5) {
      const name = MOVE_NAMES[test.lastOther.name] ?? test.lastOther.name.replace("_", " ").toUpperCase();
      text = `检测到「${name}」——不是四个答题动作之一（不计入）`;
      kind = "other";
    } else if (vision.state === "running" && !vision.seesPlayer) {
      text = "站到镜头前，全身入画（离摄像头约 2.5–3 米）";
    }
    if (last.textContent !== text) {
      last.textContent = text;
    }
    last.dataset.kind = kind;
  }
  for (const side of ["left", "right"] as const) {
    const debugEl = root.querySelector<HTMLElement>(`.pose-debug[data-side="${side}"]`);
    if (debugEl === null) {
      continue;
    }
    const label = side === "left" ? "左上勾拳" : "右上勾拳";
    const r = vision.latest?.uppercut?.[side] ?? null;
    let text: string;
    if (vision.state !== "running") {
      text = `${label}规则读数：摄像头未就绪`;
    } else if (r === null) {
      text = `${label}规则读数：—（看不到${side === "left" ? "左" : "右"}手腕，或还没站稳）`;
    } else {
      const miss = r.missing.length === 0 ? "达标" : `未过：${r.missing.map((m) => UPPERCUT_CHECK_NAMES[m] ?? m).join("、")}`;
      text = `${label}读数：起${r.lowY.toFixed(2)} 顶${r.topY.toFixed(2)} 升${r.rise.toFixed(2)} 横${r.sideways.toFixed(2)} 肘${r.elbowGap.toFixed(2)} 垂${r.elbowY.toFixed(2)} 位${r.across.toFixed(2)} 近${r.recent.toFixed(2)} · ${miss}`;
    }
    if (debugEl.textContent !== text) {
      debugEl.textContent = text;
    }
  }
}

// ---------------------------------------------------------------- the camera panel

const BONES = [
  [5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [0, 5], [0, 6],
];

function drawPanel(): void {
  const active = vision.state !== "off";
  const dialog = fight === null || fight.paused;
  panel.classList.toggle("visible", active && (fight !== null || screen.classList.contains("visible")));
  // NOTE: In the dialogues the camera covers the whole screen, see-through, behind them: the player points at what they see.
  panel.classList.toggle("full", dialog);
  document.body.classList.toggle("camera-behind", active && dialog && panel.classList.contains("visible"));
  if (!active) {
    return;
  }
  const w = dialog ? window.innerWidth : 320;
  const h = dialog ? window.innerHeight : 240;
  if (panel.width !== w || panel.height !== h) {
    panel.width = w;
    panel.height = h;
  }
  const g = panel.getContext("2d")!;
  const pose = vision.latest;
  const fw = vision.video.videoWidth || pose?.width || 640;
  const fh = vision.video.videoHeight || pose?.height || 480;
  // NOTE: The part of the camera picture to show: while pointing, the reach of the hand, through which the cursor
  // moves, so that the hand is right under it; else all of it (cut to the shape of the screen when it covers it).
  let view: Reach = { x0: 0, y0: 0, w: fw, h: fh };
  if (dialog && pointer.reach !== null) {
    view = pointer.reach;
  } else if (dialog) {
    const aspect = w / h;
    view = fw / fh > aspect ? { x0: (fw - fh * aspect) / 2, y0: 0, w: fh * aspect, h: fh } : { x0: 0, y0: (fh - fw / aspect) / 2, w: fw, h: fw / aspect };
  }
  const pixel = view.w / w;
  g.save();
  g.clearRect(0, 0, w, h);
  // NOTE: Mirrored, so that the player sees themselves as in a mirror.
  g.translate(w, 0);
  g.scale(-1, 1);
  g.scale(w / view.w, h / view.h);
  g.translate(-view.x0, -view.y0);
  if (vision.video.readyState >= 2) {
    g.globalAlpha = dialog ? 1 : 0.75;
    g.drawImage(vision.video, 0, 0, fw, fh);
    g.globalAlpha = 1;
  }
  if (pose?.keypoints && now() - pose.timestamp < 0.5) {
    const sx = fw / pose.width;
    const sy = fh / pose.height;
    const k = pose.keypoints;
    g.lineWidth = 3 * pixel;
    g.strokeStyle = "#7df9ff";
    g.shadowColor = "#00e5ff";
    g.shadowBlur = 8;
    for (const [a, b] of BONES) {
      if (k[a * 3 + 2] < 0.3 || k[b * 3 + 2] < 0.3) continue;
      g.beginPath();
      g.moveTo(k[a * 3] * sx, k[a * 3 + 1] * sy);
      g.lineTo(k[b * 3] * sx, k[b * 3 + 1] * sy);
      g.stroke();
    }
    for (const [i, color] of [
      [9, "#ff3355"],
      [10, "#ff3355"],
    ] as const) {
      if (k[i * 3 + 2] < 0.3) continue;
      g.fillStyle = color;
      g.beginPath();
      g.arc(k[i * 3] * sx, k[i * 3 + 1] * sy, 9 * pixel, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (pose?.heads && pose.hands && now() - pose.timestamp < 0.5) {
    // NOTE: While pointing: the head and the hands which YOLOX sees.
    const sx = fw / pose.width;
    const sy = fh / pose.height;
    const draw = (flat: number[], color: string) => {
      g.strokeStyle = color;
      g.lineWidth = 3 * pixel;
      for (let i = 0; i + 4 < flat.length; i += 5) {
        g.strokeRect(flat[i] * sx, flat[i + 1] * sy, (flat[i + 2] - flat[i]) * sx, (flat[i + 3] - flat[i + 1]) * sy);
      }
    };
    draw(pose.heads, "#7df9ff");
    draw(pose.hands, "#ffd23f");
  }
  g.restore();

  // NOTE: In the pose test the cards below the camera carry the feedback; no big label across the picture.
  if (screen.querySelector(".pose-test") !== null) {
    return;
  }
  let label = vision.pointing ? (point !== null ? "指着呢" : "举起手") : "准备好了";
  let color = "#ffffff";
  if (vision.state !== "running") {
    label = vision.state === "failed" ? "没有摄像头" : "加载中…";
    color = "#ffb74d";
  } else if (!vision.seesPlayer) {
    label = "站到镜头前";
    color = "#ffb74d";
  } else if (lastMove && now() - lastMove.at < 0.9) {
    label = PUNCH_LABELS[lastMove.move.name as Punch] ?? lastMove.move.name.replace("_", " ").toUpperCase();
    color = "#ffd23f";
  }
  const size = dialog ? Math.round(h * 0.045) : 28;
  g.font = `900 ${size}px 'Arial Black', Impact, sans-serif`;
  g.textAlign = "center";
  g.lineWidth = size / 4.5;
  g.strokeStyle = "rgba(0,0,0,0.8)";
  g.strokeText(label, w / 2, h - size * 0.6);
  g.fillStyle = color;
  g.fillText(label, w / 2, h - size * 0.6);
}

// ---------------------------------------------------------------- pointing with a hand

// NOTE: In the dialogues the player points with a raised hand (YOLOX finds the
// hands); in the fight they box (the pose). The cursor sticks to the nearest
// button, and holding it there clicks.
const pointer = new HandPointer();
const sticky = new StickyTargets<HTMLElement>((el) => el.getBoundingClientRect());
// NOTE: The cursor is a boxing glove, with a ring around it which fills up as the click comes.
const cursor = document.createElement("div");
cursor.className = "hand-cursor";
cursor.innerHTML = `
  <div class="ring"></div>
  <svg class="glove" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <radialGradient id="glove-shine" cx="0.38" cy="0.3" r="0.75">
        <stop offset="0" stop-color="#ff9aab" />
        <stop offset="0.45" stop-color="#e5173f" />
        <stop offset="1" stop-color="#6e0016" />
      </radialGradient>
    </defs>
    <rect x="31" y="66" width="38" height="26" rx="6" fill="#f4f4f4" stroke="#9a9a9a" stroke-width="2" />
    <path d="M38 72 L62 86 M62 72 L38 86" stroke="#b0b0b0" stroke-width="2.5" />
    <path d="M29 70 C13 60 12 30 28 17 C41 6 67 6 78 19 C89 32 87 57 73 70 Z" fill="url(#glove-shine)" stroke="#4a000e" stroke-width="2.5" />
    <path d="M30 62 C16 58 14 42 22 36 C29 31 37 36 37 44 C37 50 34 56 30 62 Z" fill="url(#glove-shine)" stroke="#4a000e" stroke-width="2.5" />
    <ellipse cx="46" cy="24" rx="13" ry="6" fill="#fff" opacity="0.55" transform="rotate(-18 46 24)" />
  </svg>`;
document.body.appendChild(cursor);
let pointedMessage: unknown = null;
let point: Point | null = null;
let hovered: HTMLElement | null = null;

function clickTargets(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("#screen.visible button:not(:disabled), #hud .pause.visible button")].filter(
    (el) => el.offsetWidth > 0 && el.offsetHeight > 0,
  );
}

function updatePointing(dt: number): void {
  pointer.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  // NOTE: In the pose test the player boxes at the camera, they do not point at buttons.
  const dialog = fight === null ? screen.classList.contains("visible") && screen.querySelector(".pose-test") === null : fight.paused;
  vision.setPointing(vision.state !== "off" && dialog);
  const message = vision.latest;
  if (!vision.pointing) {
    point = null;
    pointer.reset();
  } else if (message !== null && message !== pointedMessage && message.heads !== null && message.hands !== null) {
    pointedMessage = message;
    point = pointer.update(message.timestamp, message.heads, message.hands);
  } else if (message === null || now() - message.timestamp > 0.5) {
    point = null;
  }
  const x = point === null ? null : point.x * window.innerWidth;
  const y = point === null ? null : point.y * window.innerHeight;
  const clicked = sticky.update(dt, x, y, clickTargets());
  const stuck = sticky.stuck;
  if (hovered !== stuck) {
    hovered?.classList.remove("hand-hover");
    stuck?.classList.add("hand-hover");
    // NOTE: A long list scrolls the button under the hand into view.
    stuck?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    hovered = stuck;
  }
  stuck?.style.setProperty("--dwell", String(sticky.progress));
  cursor.classList.toggle("visible", x !== null);
  cursor.classList.toggle("stuck", stuck !== null);
  if (x !== null && y !== null) {
    // NOTE: Stuck, the cursor sits on the button: it is clear what holding still will click.
    const r = stuck?.getBoundingClientRect();
    const at = r === undefined ? { x, y } : { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
    cursor.style.transform = `translate(${at.x}px, ${at.y}px)`;
    cursor.style.setProperty("--dwell", String(sticky.progress));
  }
  if (clicked !== null) {
    clicked.classList.remove("hand-hover");
    hovered = null;
    sound.unlock();
    clicked.click();
  }
}

// ---------------------------------------------------------------- the loop

let previous = performance.now();
let statusTimer = 0;
function frame(time: number): void {
  const dt = Math.min(0.05, (time - previous) / 1000);
  previous = time;
  if (!(window as any).freeze) {
    fight?.update();
    arena.update(dt);
  }
  updatePointing(dt);
  drawPanel();
  if (poseTest !== null) {
    updatePoseTest();
  }
  statusTimer += dt;
  if (statusTimer > 0.5) {
    statusTimer = 0;
    vision.onStatus(vision.state, vision.status);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && fight === null && screen.classList.contains("visible")) {
    if (screen.querySelector(".pose-test")) {
      closePoseTest();
    } else if (screen.querySelector(".levels")) {
      vision.stop();
      sessionsScreen();
    } else if (screen.querySelector(".session-list")) {
      titleScreen();
    }
  }
});

if (import.meta.env.DEV) {
  (window as any).vision = vision;
}

// NOTE: For the screenshots of the development: ?demo=fight starts a fight at once.
const demo = new URLSearchParams(location.search).get("demo");
if (demo === "pose") {
  // NOTE: Step the boxers by hand from the console: kb.arena.player.play("hook_left"); kb.step(0.05).
  arena.setCamera("fight");
  (window as any).kb = { arena, step: (dt: number) => arena.update(dt) };
} else if (demo === "fight") {
  (window as any).kb = { arena, get fight() { return fight; } };
  const s = sessions.last() ?? sessions.create("演示");
  s.input = "keys";
  session = s;
  startFight(Number(new URLSearchParams(location.search).get("level") ?? 0));
} else {
  titleScreen();
}
