import type { Rider } from "../sim/rider";
import type { AirScore } from "../score/score";
import { flipName, trickName, type Score } from "../score/score";
import { T } from "../tuning";
import { Warp } from "./warp";
const $ = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel)!;
const FLIPS = [
  { name: "Backflip or wheelie", icon: "↺", key: "←", air: "BACK", ground: "WHEELIE" },
  { name: "Front flip or nose wheelie", icon: "↻", key: "→", air: "FRONT", ground: "NOSE" },
];
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
export interface RunSummary {
  depth: number;
  omens: number;
  title: string;
  tip: string;
  score: number;
  distance: number;
  best: number;
  newBest: boolean;
  bestTrick?: string;
  bigAir: number;
}
/** DOM overlay: stats, score, Flow meter, live trick feed, touch controls, callouts, pop cue and the results card. */
export class Hud {
  readonly el = document.createElement("div");
  readonly pad: HTMLElement;
  readonly flipButtons: HTMLElement[];
  readonly trickButton: HTMLElement;
  readonly castButton: HTMLElement;
  onRestart = () => {};
  onMute = () => {};
  onStart = () => {};
  onMenu = () => {};
  private last = 0;
  private feedText = "";
  private calloutTimer = 0;
  private bannerTimer = 0;
  /** Pikeminnow Rocket hyperspace streaks. */
  readonly warp = new Warp();
  constructor(parent: HTMLElement) {
    this.el.className = "hud";
    this.el.innerHTML = `
      <div class="lake" data-lake></div>
      <div class="speedlines" data-speedlines></div>
      <div class="zoomlines" data-zoom></div>
      <div class="edge" data-edge></div>
      <div class="flash" data-flash></div>
      <div class="floaters" data-floaters></div>
      <div class="hang" data-hang></div>
      <div class="stats"><div><b data-speed>0</b><span>KM/H</span></div><div><b data-dist>0</b><span>M</span></div></div>
      <div class="topright"><div class="score"><b data-score>0</b><span>SCORE</span><small data-best></small></div><button class="mute" data-mute aria-label="Toggle sound">🔊</button></div>
      <div class="flow" data-flow aria-label="Flow"><span>FLOW</span><i></i><i></i><i></i><i></i><i></i><b>ON FIRE</b></div>
      <div class="snagline" data-snag role="img" aria-label="Line frayed: another crash ends the run"><b>LINE FRAYED</b><i></i></div>
      <div class="badges"><span class="depth" data-depth></span><span class="buff" data-buff></span></div>
      <div class="omen" data-omen><b></b><span></span></div>
      <div class="nowplaying" data-np><i>♫</i><b></b><span></span></div>
      <div class="ticker" data-ticker><i>💭</i><span></span></div>
      <div class="bluegill" data-bluegill><p></p></div>
      <div class="wade" data-wade><img alt="Jeremy Wade on a mountain bike"><blockquote><small>A WORD FROM JEREMY WADE</small><p></p><cite></cite></blockquote></div>
      <svg class="bolt" data-bolt viewBox="0 0 100 100" preserveAspectRatio="none"><polyline /></svg>
      <div class="feed" data-feed><span></span><em></em><b></b><i></i></div>
      <div class="pad" data-pad aria-label="Hold to pump, or to dive in the air"><i data-stroke><span>HOLD · PUMP<br>AIR · DIVE</span></i></div>
      <div class="flips">${FLIPS.map((f) => `<button data-flip aria-label="${f.name}"><span>${f.icon}</span><b>${f.air}</b><kbd>${f.key}</kbd></button>`).join("")}</div>
      <button class="tricks" data-trick aria-label="Trick"><span>🐟</span><b>TRICK!</b><kbd>↑</kbd></button>
      <button class="cast" data-cast aria-label="Cast"><span>🪝</span><b>CAST!</b><small></small><kbd>SHIFT or C</kbd></button>
      <div class="reticle" data-reticle><i></i></div>
      <p class="tip" data-tip><span class="kb">Push <kbd>Space</kbd> down each slope, then let go · let go on the lip to <b>pop</b> · <kbd>←</kbd><kbd>→</kbd> flip · mash <kbd>↑</kbd> for tricks</span><span class="touch">Push down slopes · let go on the lip to <b>pop</b><br>In the air: ↺ ↻ flip · mash 🐟 for tricks</span></p>
      <p class="warn" data-warn>PUMP IT, PJ!</p>
      <div class="callout" data-callout><b></b><span></span><em></em></div>
      <div class="banner" data-banner></div>
      <div class="popcue" data-popcue><i></i><b></b></div>
      <div class="titlescreen hidden" data-title-screen role="dialog" aria-label="PJ's Dirt Jumper">
        <div class="logo"><span class="pj">PJ'S</span><b>DIRT<br>JUMPER</b><i>🎣</i></div>
        <p class="tagline">PUMP IT · POP IT · SEND IT</p>
        <button class="go" data-start>SEND IT ▶</button>
        <p class="t-best" data-t-best></p>
        <div class="t-controls">
          <span class="kb"><kbd>Space</kbd> push down slopes · let go on the lip to pop · hold in the air to dive</span><span class="kb"><kbd>←</kbd><kbd>→</kbd> flip</span><span class="kb">Mash <kbd>↑</kbd> in the air for tricks, hold it to milk one · stop before you land!</span><span class="kb">Tap <kbd>←</kbd> while riding to hold a wheelie · mix tricks for big lines</span>
          <span class="touch">Left thumb: push down each slope, let go to pop</span><span class="touch">In the air: ↺ ↻ to flip, hold PUMP to dive</span><span class="touch">Mash TRICK in the air, hold to milk one · stop before you land!</span><span class="touch">Tap ↺ while riding to wheelie · mix it up!</span><span class="touch">🪝 appears near things to hook: cast for a second air</span><span class="kb"><kbd>Shift</kbd> or <kbd>C</kbd> near a bobber, duck or fish: cast for a second air (first one's free)</span>
        </div>
        <button class="install hidden" data-install>📲 Install on this device</button>
        <p class="install-hint hidden" data-install-hint>📲 To install: tap <b>Share</b>, then <b>Add to Home Screen</b></p>
        <small>No fish were harmed. Several were proud of you.</small>
      </div>
      <div class="end hidden" data-end role="dialog" aria-label="Run over">
        <h1 data-title></h1>
        <p class="newbest hidden" data-newbest>🏆 NEW PERSONAL BEST!</p>
        <dl class="results">
          <div><dt>SCORE</dt><dd data-r-score></dd></div>
          <div><dt>DISTANCE</dt><dd data-r-dist></dd></div>
          <div><dt>BEST</dt><dd data-r-best></dd></div>
          <div><dt>BIGGEST AIR</dt><dd data-r-air></dd></div>
        </dl>
        <p class="trick" data-r-trick></p>
        <p class="deep" data-r-deep></p>
        <p class="tip2" data-r-tip></p>
        <button data-again>SEND IT AGAIN ↻</button>
        <button class="menu" data-menu>MENU</button>
      </div>`;
    this.el.prepend(this.warp.el);
    parent.append(this.el);
    this.pad = $(this.el, "[data-pad]");
    this.flipButtons = [...this.el.querySelectorAll<HTMLElement>("[data-flip]")];
    this.trickButton = $(this.el, "[data-trick]");
    this.castButton = $(this.el, "[data-cast]");
    $(this.el, "[data-again]").onclick = () => this.onRestart();
    $(this.el, "[data-mute]").onclick = () => this.onMute();
    $(this.el, "[data-start]").onclick = () => this.onStart();
    $(this.el, "[data-menu]").onclick = () => this.onMenu();
  }
  update(r: Rider, score: number, flow: number, best: number) {
    const now = performance.now();
    if (now - this.last < 80) return;
    this.last = now;
    const speed = r.state === "air" ? Math.hypot(r.vx, r.vy) : r.v;
    $(this.el, "[data-speed]").textContent = String(Math.round(speed * 3.6));
    $(this.el, "[data-dist]").textContent = String(Math.floor(r.distance));
    $(this.el, "[data-score]").textContent = fmt(score);
    $(this.el, "[data-best]").textContent = best ? `BEST ${fmt(best)}` : "";
    $(this.el, "[data-warn]").classList.toggle("show", r.state === "riding" && r.stall > 0.6);
    $(this.el, "[data-tip]").classList.toggle("hidden", r.distance > 150);
    const meter = $(this.el, "[data-flow]");
    meter.dataset.level = String(flow);
    meter.querySelectorAll("i").forEach((pip, i) => pip.classList.toggle("on", i < flow));
    $(this.el, "[data-speedlines]").style.setProperty("--s", String(Math.max(0, Math.min(1, (speed - 19) / 9))));
  }
  /** The trick line: what's in it (newest last, with what PJ is doing right now), what it's worth, and its clock. */
  line(r: Rider, score: Score) {
    const live: string[] = [],
      { line } = score;
    if (r.state === "air") {
      if (r.flips) live.push(flipName(r.flips > 0 ? "back" : "front", Math.abs(r.flips)));
      live.push(...r.airTricks.map(trickName));
    } else if (r.wheelie) live.push(`${r.wheelie > 0 ? "Wheelie" : "Nose Wheelie"} ${r.wheelieTime.toFixed(1)}s`);
    const all = [...line.labels, ...live],
      // Narrow screens fit two; the newest must never be the one cut off.
      shown = all.slice(innerWidth < 500 ? -2 : -3),
      // What PJ is doing this very moment gets the big letters.
      star = r.state === "air" && r.airTricks.length ? shown.pop()! : "",
      feed = $(this.el, "[data-feed]"),
      key = `${all.length}|${star}|${shown.join()}|${Math.round(line.points)}|${line.multiplier}`;
    feed.style.setProperty("--k", r.state === "air" || r.wheelie ? "1" : (line.left / T.lineCarry).toFixed(3));
    feed.classList.toggle("quiet", performance.now() < this.quietUntil);
    this.el.classList.toggle("omened", performance.now() < this.quietUntil);
    this.labelFlips(r);
    if (key === this.feedText) return;
    this.feedText = key;
    feed.classList.toggle("show", all.length > 0);
    if (!all.length) return;
    feed.querySelector("span")!.textContent = (all.length > shown.length + (star ? 1 : 0) ? `+${all.length - shown.length - (star ? 1 : 0)} · ` : "") + shown.join(" + ").toUpperCase();
    const big = feed.querySelector("em")!;
    if (big.textContent !== star) {
      big.textContent = star;
      big.classList.remove("go");
      void big.offsetWidth;
      big.classList.add("go");
    }
    feed.querySelector("b")!.textContent = line.active ? `${fmt(line.points)} × ${line.multiplier}` : "";
  }
  /** The button jumps with every trick, hotter the stranger things are getting (0…2). */
  tricked(weird: number) {
    this.trickButton.dataset.weird = String(weird);
    this.trickButton.classList.remove("hit");
    void this.trickButton.offsetWidth;
    this.trickButton.classList.add("hit");
  }
  private stopping = false;
  /** Just before touchdown the button says to stop mashing. */
  landSoon(on: boolean) {
    if (on === this.stopping) return;
    this.stopping = on;
    this.trickButton.classList.toggle("stop", on);
    this.trickButton.querySelector("span")!.textContent = on ? "✋" : "🐟";
    this.trickButton.querySelector("b")!.textContent = on ? "LAND!" : "TRICK!";
  }
  private flipsInAir = true;
  /** In the air these flip; on the ground the same buttons wheelie. */
  private labelFlips(r: Rider) {
    const air = r.state === "air";
    if (air === this.flipsInAir) return;
    this.flipsInAir = air;
    this.flipButtons.forEach((b, i) => (b.querySelector("b")!.textContent = air ? FLIPS[i].air : FLIPS[i].ground));
  }
  /** Current spin input, −1…1 (set every frame by the game). */
  lean = 0;
  /** A line paid out. */
  bank(points: number, multiplier: number, tricks: number) {
    const el = document.createElement("div");
    el.className = `banked${points >= T.hugeLine ? " big" : ""}`;
    el.innerHTML = "<b></b><span></span>";
    el.querySelector("b")!.textContent = `+${fmt(points)}`;
    el.querySelector("span")!.textContent = tricks > 1 ? `${tricks} TRICKS × ${multiplier}` : "";
    $(this.el, "[data-floaters]").append(el);
    setTimeout(() => el.remove(), 1500);
  }
  callout(text: string, sub = "", tone: "trick" | "grade" | "pop" | "bad" | "huge" = "trick", points = "") {
    // One big message at a time: an omen's title beats everyday shouts, and makes way for the huge ones.
    if (performance.now() < this.quietUntil) {
      if (tone !== "huge" && tone !== "bad") return;
      this.quietUntil = 0;
      $(this.el, "[data-omen]").classList.remove("go");
    }
    const el = $(this.el, "[data-callout]");
    el.className = `callout show ${tone}`;
    el.querySelector("b")!.textContent = text;
    el.querySelector("span")!.textContent = sub;
    el.querySelector("em")!.textContent = points;
    void el.offsetWidth; // restart the pop-in animation
    el.classList.add("go");
    clearTimeout(this.calloutTimer);
    this.calloutTimer = window.setTimeout(() => el.classList.remove("show", "go"), tone === "huge" ? 2000 : 1400);
  }
  landing(res: AirScore, line: string) {
    const tone = res.grade === "sketchy" ? "bad" : res.points >= T.hugeAir ? "huge" : "grade";
    this.callout(line, res.name || (res.grade === "perfect" ? "BUTTERED AND BATTERED" : ""), tone);
  }
  banner(text: string) {
    const el = $(this.el, "[data-banner]");
    el.textContent = text.toUpperCase();
    el.classList.add("show");
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => el.classList.remove("show"), 2200);
  }
  /**
   * The ring over the next lip: shrinks onto it as PJ arrives. t = seconds to the lip (null hides it).
   * It says HOLD until the pop window, then LET GO!, turning gold in the perfect window.
   */
  popCue(cue: { t: number; sx: number; sy: number; loaded: boolean; high: boolean; window: number; perfect: number } | null) {
    const el = $(this.el, "[data-popcue]");
    if (!cue) {
      el.classList.remove("show");
      return;
    }
    const inWindow = cue.t <= cue.window,
      perfect = cue.t <= cue.perfect;
    el.className = `popcue show${inWindow ? " go" : ""}${perfect ? " perfect" : ""}`;
    el.style.left = `${cue.sx}px`;
    el.style.top = `${cue.sy}px`;
    el.style.setProperty("--k", String(1 + Math.max(0, cue.t - cue.perfect) * 2.2));
    el.querySelector("b")!.textContent = inWindow ? "LET GO!" : cue.high ? "HIGH LINE: HOLD" : cue.loaded ? "READY…" : "HOLD";
  }
  /** Tints the world while PJ is under the lake. */
  lake(on: boolean) {
    $(this.el, "[data-lake]").classList.toggle("on", on);
  }
  /** The cast button and a ring on what it would hook (null hides both); `free` when it costs no Flow, `ready` if PJ can pay. */
  cast(at: { x: number; y: number; free: boolean; ready: boolean } | null) {
    const ring = $(this.el, "[data-reticle]");
    this.castButton.classList.toggle("show", !!at);
    ring.classList.toggle("show", !!at);
    if (!at) return;
    for (const el of [this.castButton, ring]) el.classList.toggle("poor", !at.ready);
    ring.style.left = `${at.x}px`;
    ring.style.top = `${at.y}px`;
    this.castButton.querySelector("small")!.textContent = at.free ? "FREE" : at.ready ? `${T.castFlow} FLOW` : `NEEDS ${T.castFlow} FLOW`;
  }
  private replay(el: HTMLElement, cls: string) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }
  /** Full-screen flash (PERFECT, huge scores, crashes). */
  flash(color = "#fff6d8") {
    const el = $(this.el, "[data-flash]");
    el.style.background = color;
    this.replay(el, "go");
  }
  /** Coloured glow pulsing in from the screen edges (Flow up, ON FIRE). */
  pulse(color: string) {
    const el = $(this.el, "[data-edge]");
    el.style.setProperty("--c", color);
    this.replay(el, "go");
  }
  /** Radial zoom lines bursting from the centre (SEND IT takeoffs). */
  zoomBurst() {
    this.replay($(this.el, "[data-zoom]"), "go");
  }
  /** Points that pop out of PJ and fly up toward the score. */
  floater(text: string, sx: number, sy: number, big: boolean) {
    const el = document.createElement("div");
    el.className = `floater${big ? " big" : ""}`;
    el.textContent = text;
    el.style.left = `${sx}px`;
    el.style.top = `${sy}px`;
    $(this.el, "[data-floaters]").append(el);
    setTimeout(() => el.remove(), 1300);
  }
  /** HANG TIME counter while PJ is up there (null hides it). */
  hang(seconds: number | null) {
    const el = $(this.el, "[data-hang]");
    // Omen titles own the middle of the screen while they're up.
    if (performance.now() < this.quietUntil) seconds = null;
    el.classList.toggle("show", seconds !== null);
    if (seconds !== null) el.textContent = `HANG TIME ${seconds.toFixed(1)}s`;
  }
  private quietUntil = 0;
  /** The frayed fishing line: how long until another crash is forgiven again. */
  snag(left: number, total: number) {
    const el = $(this.el, "[data-snag]");
    el.classList.toggle("show", left > 0);
    if (left > 0) el.style.setProperty("--k", (left / total).toFixed(3));
  }
  /** How much push is left in PJ's legs, as a ring around the pump pad (0…1). */
  stroke(k: number) {
    $(this.el, "[data-stroke]").style.setProperty("--push", `${Math.round(k * 100)}%`);
  }
  private tickerTimer = 0;
  /** PJ's passing thoughts: a small bubble near the bottom of the screen. */
  ticker(text: string) {
    if (performance.now() < this.quietUntil) return;
    const el = $(this.el, "[data-ticker]");
    el.querySelector("span")!.textContent = text;
    this.replay(el, "show");
    clearTimeout(this.tickerTimer);
    this.tickerTimer = window.setTimeout(() => el.classList.remove("show"), 3800);
  }
  /** Depth multiplier and any active omen buff, shown under the Flow meter. */
  badges(depthMult: number, buff: string) {
    const d = $(this.el, "[data-depth]"),
      b = $(this.el, "[data-buff]");
    d.textContent = depthMult > 1 ? `DEPTH ×${depthMult.toFixed(1)}` : "";
    b.textContent = buff;
  }
  /** Depth milestone: a banner with the distance and bonus. */
  milestone(distance: number, bonus: number, depthMult: number) {
    this.banner(`${distance.toLocaleString("en-US")} M — DEEPER WATER  +${fmt(bonus)}  ×${depthMult.toFixed(1)}`);
  }
  /** Big omen title card; the Bass God gets the holy treatment. */
  omen(title: string, line: string, holy: boolean) {
    this.quietUntil = performance.now() + 3600;
    $(this.el, "[data-callout]").classList.remove("show", "go");
    $(this.el, "[data-hang]").classList.remove("show");
    const el = $(this.el, "[data-omen]");
    el.className = `omen${holy ? " holy" : ""}`;
    el.querySelector("b")!.textContent = title;
    el.querySelector("span")!.textContent = line;
    this.replay(el, "go");
  }
  /** Now-playing tag when a new song starts. */
  nowPlaying(title: string, band: string) {
    const el = $(this.el, "[data-np]");
    el.querySelector("b")!.textContent = title;
    el.querySelector("span")!.textContent = band;
    this.replay(el, "go");
  }
  /** Jeremy Wade rolls onto the results screen with a quote from one of his books. */
  wade(photo: string, text: string, book: string, seconds: number) {
    const el = $(this.el, "[data-wade]"),
      img = el.querySelector("img")!;
    if (img.getAttribute("src") !== photo) img.src = photo;
    el.querySelector("p")!.textContent = `“${text}”`;
    el.querySelector("cite")!.textContent = `— Jeremy Wade, ${book}`;
    el.style.setProperty("--dur", `${seconds}s`);
    this.replay(el, "go");
  }
  hideWade() {
    $(this.el, "[data-wade]").classList.remove("go");
  }
  /** The painted bluegill slides in with a speech bubble. */
  bluegill(art: HTMLImageElement | HTMLCanvasElement, line: string, seconds: number) {
    const el = $(this.el, "[data-bluegill]");
    el.querySelector("canvas,img")?.remove();
    const copy = document.createElement("canvas");
    copy.width = art.width;
    copy.height = art.height;
    copy.getContext("2d")!.drawImage(art, 0, 0);
    // The painting faces right; flip it so every bluegill looks back at PJ.
    if (art instanceof HTMLCanvasElement) copy.style.transform = "scaleX(-1)";
    el.prepend(copy);
    el.querySelector("p")!.textContent = line;
    el.style.setProperty("--dur", `${seconds}s`);
    this.replay(el, "go");
  }
  /** A jagged lightning bolt from the top of the screen down to (sx, sy). */
  lightning(sx: number, sy: number) {
    const svg = $(this.el, "[data-bolt]") as unknown as SVGSVGElement,
      w = innerWidth,
      h = innerHeight,
      pts: string[] = [];
    let x = (sx / w) * 100 + (Math.random() - 0.5) * 30;
    const tx = (sx / w) * 100,
      ty = (sy / h) * 100;
    for (let i = 0; i <= 10; i++) {
      const k = i / 10;
      x = x + (tx - x) * 0.3 + (i < 10 ? (Math.random() - 0.5) * 8 : 0);
      pts.push(`${i === 10 ? tx : x},${k * ty}`);
    }
    svg.querySelector("polyline")!.setAttribute("points", pts.join(" "));
    this.replay(svg as unknown as HTMLElement, "go");
  }
  setMuted(muted: boolean) {
    $(this.el, "[data-mute]").textContent = muted ? "🔇" : "🔊";
  }
  showEnd(s: RunSummary) {
    $(this.el, "[data-title]").textContent = s.title;
    $(this.el, "[data-newbest]").classList.toggle("hidden", !s.newBest);
    $(this.el, "[data-r-score]").textContent = fmt(s.score);
    $(this.el, "[data-r-dist]").textContent = `${Math.floor(s.distance)} m`;
    $(this.el, "[data-r-best]").textContent = fmt(s.best);
    $(this.el, "[data-r-air]").textContent = `${s.bigAir.toFixed(1)} s`;
    $(this.el, "[data-r-trick]").textContent = s.bestTrick ? `Best trick: ${s.bestTrick}` : "";
    $(this.el, "[data-r-deep]").textContent = s.depth ? `Deep water: ${s.depth} milestone${s.depth > 1 ? "s" : ""} · ${s.omens} omen${s.omens === 1 ? "" : "s"} witnessed` : "";
    $(this.el, "[data-r-tip]").textContent = s.tip;
    $(this.el, "[data-end]").classList.remove("hidden");
    $(this.el, "[data-again]").focus();
  }
  /** Title screen over the attract-mode ride; the gameplay HUD hides behind it. */
  showTitle(best: number, seed: number, oldBest: number) {
    this.el.classList.add("attract");
    $(this.el, "[data-t-best]").textContent = `${best ? `BEST ${fmt(best)} · ` : ""}DAILY LINE #${seed}${oldBest ? ` · OLD-SCHOOL BEST ${fmt(oldBest)}` : ""}`;
    $(this.el, "[data-title-screen]").classList.remove("hidden");
    $(this.el, "[data-start]").focus();
  }
  hideTitle() {
    this.el.classList.remove("attract");
    $(this.el, "[data-title-screen]").classList.add("hidden");
  }
  hideEnd() {
    $(this.el, "[data-end]").classList.add("hidden");
    this.hideWade();
  }
}
