import * as THREE from "three";
import { createStage, type Stage } from "./render/stage";
import { TrackView } from "./render/trackView";
import { RiderView } from "./render/riderView";
import { CameraRig } from "./render/cameraRig";
import { Backdrop } from "./render/backdrop";
import { FX } from "./render/fx";
import { Trail } from "./render/trail";
import { Input } from "./input/input";
import { Hud } from "./ui/hud";
import { TrackGen } from "./track/generate";
import { tierAt } from "./track/tiers";
import type { Track } from "./track/track";
import { airGravity, createRider, freshAir, shown, step, timeToGround, trickStep, wrapAngle, type BailReason, type Rider, type SimEvent } from "./sim/rider";
import { TRICKS, trickId } from "./sim/tricks";
import { botActions, stuntActions } from "./sim/bot";
import { Score, flipName } from "./score/score";
import type { Banked } from "./score/line";
import { DAD_FIRST, Lines, landKey } from "./lines";
import { Sound } from "./audio/sound";
import { storage } from "./storage";
import { Director, OMENS, type OmenKind, type OmenSpec } from "./weird/director";
import { Omens } from "./weird/omens";
import { PikeminnowRocket } from "./weird/rocket";
import { Quality } from "./render/quality";
import { Carry } from "./sim/carry";
import { dropPoint } from "./sim/slipstream";
import { reelPlan, sling, slingArc, targetInReach } from "./sim/sling";
import { troutBack } from "./sim/trout";
import { TroutRide } from "./weird/trout";
import { HookReel } from "./weird/reel";
import { CastView } from "./render/castView";
import { recover, Snags } from "./sim/snag";
import { T } from "./tuning";
import { wadeQuote } from "./wade";
import wadePhoto from "./assets/wade.webp";
const TIPS: Record<BailReason | "stalled", string> = {
  stalled: "Push on the downslopes, then let go. Holding on slows you down.",
  cased: "Too short. Let go to float farther, and pop the lip.",
  huck: "Overshot onto the flat. Line up with the landing.",
  sideways: "Line the bike up with the landing before you touch down.",
};
const V = new THREE.Vector3(),
  V2 = new THREE.Vector2();
/** How PJ hangs off a ride when not doing anything else. */
const HOLDING_ON = trickId("superman");
/** Fixed-step simulation (T.simHz) with interpolated rendering, effects, sound and the run's score. */
export class Game {
  readonly stage: Stage;
  readonly hud: Hud;
  readonly input: Input;
  readonly trackView: TrackView;
  readonly riderView = new RiderView();
  readonly backdrop = new Backdrop();
  readonly fx = new FX();
  readonly trail = new Trail();
  readonly sound = new Sound();
  readonly lines = new Lines();
  readonly cam: CameraRig;
  gen: TrackGen;
  rider: Rider;
  score = new Score();
  director = new Director(0);
  readonly omens: Omens;
  readonly rocket: PikeminnowRocket;
  /** Lowers the render resolution on devices that can't keep up. */
  private quality = new Quality(Math.min(devicePixelRatio, 2));
  readonly casts = new CastView();
  readonly trout: TroutRide;
  private readonly reel = new HookReel();
  private rocketAt = -99;
  /** `?omen=giantHook` (or any other) summons it soon after the start and again every 25 s, to try it out. */
  private readonly tryOmen = OMENS.find((o) => o.kind === new URLSearchParams(location.search).get("omen"))?.kind;
  private tryIn = 0;
  /** Whatever has hold of PJ instead of the physics. */
  readonly carry = new Carry();
  private omensSeen = 0;
  /** `?autopilot` lets the reference bot ride; `?autopilot=tricks` adds tricks (demo, smoke tests). */
  autopilot: false | "bot" | "tricks";
  /** Title screen (attract-mode ride behind it) or a real run. `?autopilot` skips the title (tests, demos). */
  mode: "title" | "play" = "play";
  /** Event types in order, for tests. */
  readonly log: string[] = [];
  /** Trick lines changed the scoring, so bests start fresh; the old one is still shown on the title screen. */
  private best = Number(storage("pj-best-2")) || 0;
  private oldBest = Number(storage("pj-best")) || 0;
  private prev = { x: 0, y: 0, pitch: 0 };
  private acc = 0;
  private last = 0;
  private clock = 0;
  private emitClock = 0;
  private tier = "";
  private backY = NaN;
  private hitstop = 0;
  private slowmo = 0;
  private freeze = 0;
  private apexDone = false;
  private bailClock = -1;
  /** Forgives one mistake at a time; `snagged` while PJ tumbles before getting back on. */
  private snags = new Snags();
  private snagged = false;
  private bailReason: BailReason = "sideways";
  private bailLine = "";
  /** An early cast press counts until this clock time; whether its line is already out; and whether PJ has cast this run. */
  private castUntil = 0;
  private lineOut = false;
  private castBefore = false;
  private frozen = false;
  private ended = false;
  private midTrick = false;
  private perfectStreak = 0;
  private chatterIn = 16;
  private speedQuipAt = -99;
  /** Dad Bluegill drops back in once PJ has met him; clock of his next visit. */
  private dadMet = false;
  private dadIn = 0;
  private dadAt = -99;
  constructor(
    container: HTMLElement,
    public seed: number,
  ) {
    const q = new URLSearchParams(location.search).get("autopilot");
    this.autopilot = q === null ? false : q === "tricks" ? "tricks" : "bot";
    this.stage = createStage(container);
    this.hud = new Hud(container);
    this.input = new Input(window, this.hud.pad, this.hud.flipButtons, this.hud.trickButton, this.hud.castButton);
    this.gen = new TrackGen(seed);
    this.rider = createRider();
    this.trackView = new TrackView(this.gen.track);
    this.cam = new CameraRig(this.stage.camera);
    if (new URLSearchParams(location.search).has("closeup")) this.cam.zoom = 0.28;
    this.omens = new Omens({
      scene: this.stage.scene,
      camera: this.stage.camera,
      hud: this.hud,
      sound: this.sound,
      fx: this.fx,
      backdrop: this.backdrop,
      shake: (metres) => this.cam.punch(0, metres),
      screen: (x, y, z = 0) => this.screen(x, y, z),
    });
    this.rocket = new PikeminnowRocket(this.fx);
    this.trout = new TroutRide(this.fx);
    this.stage.scene.add(this.backdrop.root, this.trackView.root, this.riderView.root, this.fx.root, this.trail.mesh, this.omens.root, this.rocket.root, this.casts.root, this.trout.root);
    this.hud.onRestart = () => this.reset();
    this.hud.onMute = () => {
      this.sound.toggle();
      this.hud.setMuted(this.sound.muted);
    };
    this.hud.setMuted(this.sound.muted);
    this.hud.onStart = () => this.startRun();
    this.sound.onSong = (s) => this.hud.nowPlaying(s.title, s.band);
    this.hud.onMenu = () => this.toTitle();
    const unlock = () => this.sound.unlock();
    // iOS Safari only unlocks audio (and speech) from a finger lift, so listen for those too.
    for (const type of ["pointerdown", "touchend", "click"]) addEventListener(type, unlock);
    addEventListener("resize", () => this.stage.resize());
    addEventListener("keydown", (e) => {
      unlock();
      if (e.code === "KeyM") this.hud.onMute();
      if (e.code === "KeyN") this.sound.nextSong();
      if (this.mode === "title" && (e.code === "Space" || e.code === "Enter")) {
        e.preventDefault();
        this.startRun();
      } else if ((e.code === "KeyR" || e.code === "Enter") && this.ended) this.reset();
      else if (e.code === "Escape" && this.ended) this.toTitle();
    });
    this.stage.resize();
    this.riderView.warmUp(this.stage.renderer, this.stage.scene, this.stage.camera);
    this.reset(seed);
    if (!this.autopilot) this.toTitle();
    requestAnimationFrame((t) => this.frame(t));
  }
  reset(seed = this.seed) {
    this.seed = seed;
    this.gen = new TrackGen(seed);
    // A different shuffle every run, and tricks seen lately wait their turn, so no two runs open the same way.
    const { used } = this.rider;
    this.rider = createRider();
    this.rider.rolls = Math.floor(Math.random() * 1e4);
    this.rider.used = used.map((n) => Math.min(1, n - Math.min(...TRICKS.map((_, i) => used[i] ?? 0))));
    this.rider.y = this.gen.track.heightAt(this.rider.x);
    this.score = new Score();
    this.score.onBank = (b) => this.banked(b);
    this.director = new Director(seed);
    this.omensSeen = 0;
    this.omens.clear();
    this.carry.cancel();
    this.casts.clear();
    this.trout.clear();
    this.input.takeCast();
    this.input.dropTaps();
    this.castUntil = 0;
    this.castBefore = false;
    this.tryIn = 4;
    this.rocketAt = -99;
    this.prev = { x: this.rider.x, y: this.rider.y, pitch: this.rider.pitch };
    this.acc = 0;
    this.tier = "";
    this.backY = NaN;
    this.hitstop = this.slowmo = this.freeze = 0;
    this.bailClock = -1;
    this.snags = new Snags();
    this.snagged = false;
    this.frozen = this.ended = false;
    this.perfectStreak = 0;
    this.chatterIn = 12 + Math.random() * 8;
    this.dadMet = false;
    this.riderView.reassemble();
    this.fx.clear();
    this.trail.clear();
    this.hud.hang(null);
    this.trackView.reset(this.gen.track);
    this.cam.snap();
    this.hud.hideEnd();
  }
  private handle(e: SimEvent) {
    this.log.push(e.type);
    const r = this.rider,
      at = V.set(r.x, r.y, 0.3);
    switch (e.type) {
      case "pop":
        this.sound.play(e.perfect ? "perfectPop" : "pop");
        this.hud.callout(this.lines.pick(e.perfect ? "perfectPop" : "pop", this.depth), "", "pop");
        this.score.handle(e);
        break;
      case "takeoff": {
        this.apexDone = false;
        const landY = this.gen.track.nextJump(r.lipX)?.aim?.landY ?? r.y,
          hang = (r.vy + Math.sqrt(Math.max(0, r.vy * r.vy + 2 * airGravity(r) * (r.y - landY)))) / airGravity(r);
        if (hang >= 1.3) {
          this.hud.callout(this.lines.pick("send", this.depth), "", "pop");
          this.hud.zoomBurst();
          this.sound.play("whoosh");
          this.cam.punch(5, 0.15);
        }
        this.fx.clods(at, 10, V2.set(r.vx * 0.25, 2.5), 2.5, "#b06a35");
        this.fx.dust(at, 6, { size: 1.2, spread: 1.4, rise: 1, life: 1.1 });
        break;
      }
      case "trick":
        this.tricked(e.id, e.nth);
        break;
      case "flip":
        this.hud.callout(`${flipName(e.dir, e.total).toUpperCase()}!`, "", e.total >= 2 ? "huge" : "trick");
        this.sound.play("trick", e.total);
        this.cam.punch(2 + e.total * 2, 0.08);
        this.fx.sparks(V.set(r.x, r.y + 1, 0.4), 10 * e.total, "#c6ff3d", 0.6);
        break;
      case "land": {
        // A flip button still held on touchdown must not become a wheelie.
        this.input.spendFlips();
        const flowBefore = this.score.flow,
          res = this.score.handle(e)!,
          k = Math.min(1.5, e.airTime * 0.6);
        this.riderView.absorb(0.5 + 0.3 * k);
        this.fx.dust(at, Math.round(8 + 10 * k), { size: 1.4, spread: 2, rise: 0.8, life: 1.2 });
        this.fx.clods(at, 8, V2.set(r.v * 0.3, 2.5), 3, "#b06a35");
        this.buzz(e.grade === "perfect" ? 30 : 10);
        if (e.grade === "perfect") {
          this.hitstop = 0.09;
          this.cam.punch(9, 0.35);
          const up = at.clone().setY(at.y + 1);
          this.fx.ring(up, 5, "#ffe7a0", 0.5);
          this.fx.ring(up, 3, "#c6ff3d", 0.35);
          this.fx.flash(up, 5, "#fff3c0");
          this.fx.sparks(up, 36);
          this.hud.flash();
          this.sound.play("perfect");
          if (res.points) this.sound.play("cheer");
        } else if (e.grade === "sketchy") {
          this.cam.punch(2, 0.35);
          this.sound.play("sketchy");
        } else {
          this.cam.punch(3, 0.12);
          this.sound.play("land", k);
        }
        const line = this.landingLine(res, e.airTime);
        this.hud.landing(res, line);
        this.perfectStreak = e.grade === "perfect" ? this.perfectStreak + 1 : 0;
        if (this.perfectStreak >= 3) this.hud.banner(this.lines.pick("streak", this.depth, { n: this.perfectStreak }));
        if (res.points >= T.hugeAir && !(this.dadMet && Math.random() < 0.35 && this.dad("dadHype"))) this.sound.speak(line, "hype", 8);
        if (res.points >= T.hugeAir) {
          this.fx.confetti(at.clone().setY(at.y + 1), 40);
          this.hud.pulse("#ffd23a");
        }
        if (res.tricks.length && res.name !== res.tricks.join(" + ")) this.sound.play("reel");
        if (res.flowChange > 0) {
          if (this.score.flow === T.flowMax && flowBefore < T.flowMax) {
            const fire = this.lines.pick("onFire", this.depth);
            this.hud.banner(fire);
            this.sound.speak(fire, "hype", 6);
            this.hud.pulse("#ff6a2e");
            this.sound.play("onFire");
          } else {
            this.hud.pulse("#c6ff3d");
            this.sound.play("flowUp");
          }
        }
        break;
      }
      case "wheelie":
        this.score.handle(e);
        this.input.spendFlips();
        if (e.looped) {
          this.hud.callout(this.lines.pick("loopOut", this.depth), "", "bad");
          this.sound.play("sketchy");
          this.cam.punch(4, 0.3);
          this.buzz(60);
        } else this.sound.play("pop");
        break;
      case "pump": {
        this.score.handle(e);
        if (this.mode !== "play") break;
        const sp = this.screen(r.x, r.y + 1.8);
        this.hud.floater(`PUMP! +${Math.max(1, Math.round(e.gain * 3.6))}`, sp.x, sp.y, false);
        this.buzz(12);
        break;
      }
      case "deck": {
        const trout = e.deck.kind === "trout",
          points = Math.round((trout ? T.troutPoints : T.deckPoints) * this.director.mult);
        this.score.award(points);
        if (trout) this.buzz([20, 40, 20]);
        this.hud.callout(this.lines.pick(trout ? "trout" : "highLine", this.depth), "", trout ? "huge" : "trick", `+${points.toLocaleString("en-US")}`);
        this.fx.sparks(at.clone().setY(r.y + 0.5), 24, "#ffe7a0");
        this.sound.play("reel");
        break;
      }
      case "flick":
        this.apexDone = true;
        this.hud.callout(this.lines.pick("flick", this.depth), "", "huge");
        this.hud.zoomBurst();
        this.sound.play("slam");
        this.sound.play("whoosh");
        this.cam.punch(12, 0.5);
        this.fx.clods(at, 30, V2.set(6, 6), 4, "#7a5a3a");
        this.buzz(60);
        break;
      case "bail":
        this.snagged = this.mode === "play" && this.snags.mistake(r.distance) === "snag";
        if (this.snagged) this.score.snag();
        this.buzz(this.snagged ? [40, 40, 40] : 180);
        this.bailReason = e.reason;
        this.bailLine = this.lines.pick(this.snagged ? "snag" : e.reason, this.depth);
        this.sound.speak(this.bailLine, "hype");
        this.perfectStreak = 0;
        this.riderView.yardSale({ vx: r.vx, vy: r.vy }, this.stage.scene, Math.sign(r.vx) || 1);
        this.fx.dust(at, 18, { size: 2, spread: 2.5, rise: 1, life: 1.6 });
        this.fx.clods(at, 24, V2.set(r.vx * 0.3, 4), 4, "#b06a35");
        this.cam.punch(12, 0.8);
        this.hud.flash("#ff4fa3");
        this.sound.play("bail");
        this.sound.play("slam");
        this.bailClock = 0;
        break;
      case "stalled":
        if (this.mode === "play" && this.snags.mistake(r.distance) === "snag") {
          // Dad Bluegill gives PJ a shove.
          this.score.snag();
          this.remount();
          this.dadAt = this.clock;
          this.omens.dad(this.lines.pick("shove", this.depth));
          this.cam.punch(8, 0.3);
          this.sound.play("whoosh");
          this.buzz(60);
          break;
        }
        this.sound.play("stall");
        this.endRun("stalled", this.lines.pick("stalled", this.depth));
        break;
    }
  }
  /** A line paid out: the bigger, the louder. */
  private banked({ points, multiplier, tricks }: Banked) {
    if (!points) return;
    this.hud.bank(points, multiplier, tricks);
    this.sound.play("reel");
    this.buzz(20);
    if (points < T.hugeLine) return;
    this.sound.play("airhorn");
    this.sound.play("cheer");
    this.fx.confetti(V.set(this.rider.x, this.rider.y + 1.5, 0), 70);
    this.hud.flash("#ffe9a8");
    this.buzz([30, 30, 80]);
  }
  /** Vibration, on devices that have it (iPhones don't let web pages). */
  private buzz(pattern: number | number[]) {
    if (this.mode === "play" && !this.autopilot) navigator.vibrate?.(pattern);
  }
  /** Back on the bike after a snag, rolling. */
  private remount() {
    const r = this.rider,
      fell = this.riderView.focus().x;
    this.riderView.reassemble();
    recover(r, this.gen.track);
    // A crash out of a long throw can end far from where PJ gets back on.
    if (Math.abs(r.x - fell) > 10) this.cam.snap();
    // If the trout is up right there, PJ gets back on the trout.
    const { trout } = this.gen.track;
    if (trout && r.x >= trout.x0 && r.x < trout.x1) Object.assign(r, { deck: trout, y: trout.line.heightAt(r.x), pitch: trout.line.angleAt(r.x) });
    this.prev = { x: r.x, y: r.y, pitch: r.pitch };
    this.acc = 0;
    this.trail.clear();
    this.snagged = this.frozen = false;
    this.bailClock = -1;
    this.freeze = 0;
    this.fx.dust(V.set(r.x, r.y, 0.3), 12, { size: 1.4, spread: 1.6, rise: 1, life: 0.9 });
  }
  /** Milestones reached this run: deeper runs unlock weirder lines. */
  private get depth() {
    return this.director.depth;
  }
  /** The landing headline: combo names get their own lines, long airs get hang-time lines, then by points and grade. */
  private landingLine(res: { name: string; points: number; grade: "perfect" | "buttery" | "clean" | "sketchy"; tricks: string[] }, airTime: number) {
    if (res.grade === "sketchy") return this.lines.pick(this.midTrick ? "trickLand" : "sketchy", this.depth);
    const combo = this.lines.combo(res.name);
    if (combo && Math.random() < 0.65) return combo;
    if (airTime >= 2.2 && Math.random() < 0.45) return this.lines.pick("hang", this.depth);
    if (res.points) return this.lines.pick(landKey(res.points), this.depth);
    return this.lines.pick(res.grade, this.depth);
  }
  /** PJ's inner monologue while riding, and speed quips when really flying. */
  private chatter(dt: number, r: Rider) {
    if (this.mode !== "play" || (r.state !== "riding" && r.state !== "air")) return;
    const speed = r.state === "air" ? Math.hypot(r.vx, r.vy) : r.v;
    if (speed > 26 && this.clock - this.speedQuipAt > 14) {
      this.speedQuipAt = this.clock;
      this.hud.ticker(this.lines.pick("speed", this.depth));
      return;
    }
    if (this.dadMet && (this.dadIn -= dt) <= 0 && r.state === "riding" && this.dad("dad")) {
      this.score.award(T.dadPoints);
      this.hud.banner(`FATHERLY WISDOM +${T.dadPoints}`);
      return;
    }
    this.chatterIn -= dt;
    if (this.chatterIn > 0 || r.state !== "riding") return;
    this.chatterIn = 14 + Math.random() * 12;
    this.hud.ticker(this.lines.pick("chatter", this.depth));
  }
  /** Dad Bluegill pipes up (not too often); true if he did. */
  private dad(key: "dad" | "dadHype" | "dadBail" | "dadSon") {
    if (this.clock - this.dadAt < 12) return false;
    this.dadAt = this.clock;
    this.dadIn = 35 + Math.random() * 25;
    this.omens.dad(this.lines.pick(key, this.depth));
    return true;
  }
  /** The Pikeminnow Rocket swoops in and hooks PJ at the top of a big air (also a test hook: `game.launchRocket()`). */
  launchRocket() {
    const r = this.rider;
    if (this.gen.track.trout || !this.carry.take(this.rocket, r)) return;
    this.rocketAt = this.clock;
    this.gen.ensure(r.x + T.rocketMeters + 300);
    const drop = dropPoint(this.gen.track, r.x, T.rocketMeters);
    this.gen.ensure(drop + 260);
    this.rocket.start(r.x, r.state === "air" ? r.y : r.y + 1.5, drop);
    Object.assign(r, { ...freshAir(), state: "air", pump: false, preload: 0, place: "rocket", vy: 0 });
    this.slowmo = 0;
    this.hud.hang(null);
    this.hud.callout(this.lines.pick("rocket", this.depth), "Pikeminnow Rocket", "huge");
    this.sound.play("rocket");
    this.hud.nowPlaying("Hyperspace Bait", "Pikeminnow Rocket");
    this.sound.play("whoosh");
    this.sound.speak("Pikeminnow rocket! Hold on!", "hype");
  }
  /** Another trick: a rising note, a puff of colour, and sparkles once things get surreal. */
  private tricked(id: number, nth: number) {
    const r = this.rider,
      { weird } = TRICKS[id];
    this.hud.tricked(weird);
    this.sound.play("mash", nth);
    this.fx.sparks(V.set(r.x, r.y + 1.2, 0.5), 6 + weird * 8, ["#ffd1e4", "#ffb03a", "#8ff7ff"][weird], 0.45);
    if (weird === 2) this.cam.punch(2, 0.06);
    this.buzz(8);
  }
  /** What a cast would do right now, if anything. */
  private castable(r: Rider, track: Track) {
    if (this.carry.active || track.trout) return undefined;
    if (this.omens.baited && (r.state === "riding" || r.state === "air")) return { bait: this.omens.bait };
    const target = targetInReach(track, r),
      arc = target && slingArc(track, r.x, r.y, airGravity(r));
    return target && arc ? { target, arc } : undefined;
  }
  /** A cast with nothing in reach yet: the line still goes out, and it hooks the next thing that comes close enough in time. */
  private practiceCast(r: Rider, track: Track) {
    this.lineOut = true;
    this.casts.hook(r.x + 9, r.y + 5);
    this.sound.play("reel");
    let coming = false;
    for (let j = track.nextJump(r.x - 30); j && j.lipX < r.x + T.castAhead; j = track.nextJump(j.lipX + 0.01)) coming ||= !!j.target && !j.target.used && j.target.x > r.x;
    if (coming) return;
    const p = this.screen(r.x + 3, r.y + 4);
    this.hud.floater(this.lines.pick("noBite", this.depth), p.x, p.y, false);
  }
  /** Offers a cast when something is in reach, and does it when the button goes down (or went down just before). */
  private updateCast(r: Rider, track: Track) {
    if (this.input.takeCast() && (r.state === "riding" || r.state === "air") && !this.carry.active) this.castUntil = this.clock + T.castWait;
    const now = this.castable(r, track),
      pressed = this.clock < this.castUntil;
    if (!pressed) this.lineOut = false;
    if (!now) {
      if (pressed && !this.lineOut) this.practiceCast(r, track);
      return this.hud.cast(null);
    }
    const free = !!now.bait || !this.castBefore,
      ready = free || this.score.flow >= T.castFlow,
      spot = now.bait ?? now.target,
      p = this.screen(spot.x, spot.y);
    this.hud.cast({ ...p, free, ready });
    if (!pressed && !(this.autopilot === "tricks" && ready)) return;
    this.castUntil = 0;
    if (now.bait) return this.takeBait(r, track);
    if (!free && !this.score.spendFlow(T.castFlow)) {
      this.hud.floater(this.lines.pick("noFlow", this.depth), p.x, p.y, false);
      return;
    }
    now.target.used = this.castBefore = true;
    sling(r, now.arc);
    this.score.cast();
    this.casts.hook(now.target.x, now.target.y);
    // The throw is PJ's: no rocket, just a beat of slow motion to pick the next trick.
    this.apexDone = true;
    this.slowmo = 0.3;
    this.hud.callout(this.lines.pick("cast", this.depth), "", "trick");
    this.hud.zoomBurst();
    this.sound.play("reel");
    this.sound.play("whoosh");
    this.cam.punch(8, 0.2);
    this.fx.sparks(V.set(now.target.x, now.target.y, 0.2), 22, "#8ff7ff", 0.7);
    this.buzz(25);
  }
  /** PJ takes the bait: the giant hook hauls him into the sky. */
  private takeBait(r: Rider, track: Track) {
    this.gen.ensure(r.x + 700);
    const plan = reelPlan(track, r.x);
    if (!plan || !this.carry.take(this.reel, r)) return;
    this.casts.hook(this.omens.bait.x, this.omens.bait.y);
    this.reel.start(r.x, r.y, plan);
    Object.assign(r, { ...freshAir(), state: "air", pump: false, preload: 0, place: "hook", vy: 0 });
    this.omens.reel(true);
    this.slowmo = 0;
    this.hud.hang(null);
    const points = Math.round(T.reelPoints * this.director.mult);
    this.score.award(points);
    this.hud.callout(this.lines.pick("reeled", this.depth), "", "huge", `+${points.toLocaleString("en-US")}`);
    this.sound.play("reel");
    this.sound.play("whoosh");
    this.cam.punch(10, 0.5);
    this.buzz([30, 30, 60]);
  }
  /** The Land Trout comes up under the trail ahead. */
  private raiseTrout(r: Rider) {
    const speed = r.state === "air" ? r.vx : r.v,
      ahead = Math.max(34, speed * 2.4);
    this.gen.ensure(r.x + ahead + T.troutLength + T.slingReach + 260);
    const back = this.gen.track.trout ? undefined : troutBack(this.gen.track, r.x, ahead);
    this.omens.ridden = !!back;
    if (!back) return;
    this.gen.track.trout = back;
    this.trout.start(back);
  }
  /** Omens PJ can play in: lake air is slow and floaty, and the trout leaves once PJ is off it. */
  private playable(r: Rider, dt: number, x: number, track: Track) {
    // Gravity only changes with the wheels on the ground, so every flight lands where it was aimed.
    if (r.state !== "air") r.gravity = this.omens.left("lakeSky") > 0 ? T.lakeGravity : 1;
    this.hud.lake(this.omens.left("lakeSky") > 1);
    if (this.trout.update(dt, x, (gx) => track.heightAt(gx))) track.trout = undefined;
    if (this.tryOmen && this.mode === "play" && (this.tryIn -= dt) <= 0 && !this.carry.active && !track.trout) {
      this.tryIn = 25;
      this.summon(this.tryOmen);
    }
  }
  /** Something is carrying PJ: it owns their position until touchdown, then the sim takes over again. */
  private carried(r: Rider, dt: number, track: Track) {
    const by = this.carry.carriedBy(this.rocket) ? "rocket" : "",
      { tap, hold } = this.input.actions();
    // PJ can show off while being carried, right up to letting go.
    if (!this.carry.dropping && trickStep(r, { tap: tap || (this.autopilot === "tricks" && (r.trick < 0 || r.trickFor > T.trickTap - 0.02)), hold }, dt, true)) this.tricked(r.trick, r.airTricks.length);
    const did = r.airTricks,
      event = this.carry.advance(r, track, dt);
    this.prev = { x: r.x, y: r.y, pitch: r.pitch };
    if (event === "warp") {
      this.sound.play("warp");
      this.hud.flash("#dff6ff");
      this.cam.punch(14, 0.5);
    } else if (event === "released") {
      this.omens.reel(false);
      this.apexDone = true;
      this.hud.callout("LET GO!", "Trick all the way down!", "trick");
      this.sound.play("whoosh");
      this.cam.punch(8, 0.2);
    } else if (event === "landed" && by === "rocket") {
      this.score.ride(shown(did));
      this.rocketLanding(r);
    }
  }
  /** Back on the dirt, flat out, with a hero landing. */
  private rocketLanding(r: Rider) {
    const points = Math.round(T.rocketPoints * this.director.mult),
      at = V.set(r.x, r.y, 0);
    this.score.award(points);
    this.hud.callout(this.lines.pick("slipstream", this.depth), "Rocket ride", "huge", `+${points.toLocaleString("en-US")}`);
    this.fx.ring(at, 4, "#8ff7ff", 0.5);
    this.fx.dust(at, 26, { size: 2.4, spread: 3, rise: 1.4, life: 1.4 });
    this.fx.sparks(at.clone().setY(r.y + 1), 40, "#bff6ff");
    this.cam.punch(8, 0.6);
    this.hud.flash("#e4fbff");
    this.hud.pulse("#8ff7ff");
    this.sound.play("slam");
    this.sound.play("cheer");
  }
  /** A personal best over T.wadeScore earns a word from Jeremy Wade: the next of his quotes, in his (British) voice. */
  showWade() {
    const n = Number(storage("pj-wade")) || 0,
      q = wadeQuote(n);
    storage("pj-wade", String(n + 1));
    this.hud.wade(wadePhoto, q.text, q.book, 16);
    this.sound.play("depth");
    const run = this.director;
    setTimeout(() => this.director === run && this.ended && this.sound.speak(q.text, "wade"), 1200);
  }
  /** Headlines an omen. Dad Bluegill says his own line. */
  private announce(o: OmenSpec) {
    this.hud.omen(o.title, o.kind === "proudBluegill" ? "" : o.line, !!o.holy);
  }
  /** Test hook: summon an omen now (art review, smoke tests). */
  summon(kind: OmenKind) {
    const o = OMENS.find((x) => x.kind === kind)!;
    this.announce(o);
    this.startOmen(kind, o.duration);
  }
  /** Test hook: wipe out right now, ending the run unless `final` is false (then it's an ordinary mistake). */
  crash(final = true) {
    if (this.rider.state !== "riding" && this.rider.state !== "air") return;
    if (final) this.snags.left = this.snags.total = 1;
    this.carry.cancel();
    if (this.rider.state === "riding") Object.assign(this.rider, { vx: this.rider.v, vy: 3 });
    this.rider.state = "bailed";
    this.handle({ type: "bail", reason: "sideways" });
  }
  /** Title screen: the stunt bot rides the Daily Line behind the logo, forever. */
  toTitle() {
    this.mode = "title";
    this.autopilot = "tricks";
    this.reset();
    this.hud.showTitle(this.best, this.seed, this.oldBest);
  }
  startRun() {
    this.sound.unlock();
    this.mode = "play";
    this.autopilot = false;
    this.hud.hideTitle();
    this.reset();
  }
  private endRun(reason: BailReason | "stalled", title: string) {
    // The attract ride just loops quietly.
    if (this.mode === "title") return this.reset();
    if (this.ended) return;
    this.ended = true;
    // An unbanked line goes down with PJ.
    this.score.snag();
    const total = this.score.total,
      newBest = total > this.best;
    if (newBest) {
      this.best = total;
      storage("pj-best-2", String(total));
      this.sound.play("best");
    }
    this.hud.showEnd({
      title,
      tip: TIPS[reason],
      score: total,
      distance: this.rider.distance,
      best: this.best,
      newBest,
      bestTrick: this.score.best?.name,
      bigAir: this.score.bestAirTime,
      depth: this.director.depth,
      omens: this.omensSeen,
    });
    // Wade shows up for the first million-point run, then only for personal bests beyond it.
    if (total >= T.wadeScore && newBest) this.showWade();
    else if (this.dadMet && reason !== "stalled") {
      this.dadAt = -99;
      this.dad("dadBail");
    }
  }
  /** Rooster tail while pumping downhill, dust at speed, and a fire trail at max Flow. */
  private emit(dt: number, r: Rider, x: number, y: number, pitch: number) {
    if (dt <= 0 || this.riderView.yard) return;
    this.emitClock += dt;
    const rear = V.set(x - 0.55 * Math.cos(pitch), y - 0.55 * Math.sin(pitch) + 0.08, 0.25),
      slope = this.gen.track.slopeAt(r.x);
    while (this.emitClock > 0.03) {
      this.emitClock -= 0.03;
      if (r.state === "riding") {
        if (r.pump && slope < -0.05 && r.v > 8) {
          this.fx.clods(rear, 2, V2.set(-r.v * 0.35 - 1, 2.5 + r.v * 0.12), 1.6, "#9a5a2e");
          this.fx.dust(rear, 1, { size: 0.9, spread: 0.6, rise: 0.8, life: 0.8, push: -2 });
        } else if (r.v > 12 && Math.random() < 0.5) this.fx.dust(rear, 1, { size: 0.7, spread: 0.4, rise: 0.5, life: 0.7, alpha: 0.5, push: -1 });
      }
      if (this.score.flow >= T.flowMax) this.fx.fire(rear, 2);
    }
  }
  /** Shows the pop ring over the next lip for the last 0.9 s of the approach. */
  private updatePopCue(r: Rider, track: Track) {
    const jump = r.state === "riding" && r.deck?.kind !== "trout" ? track.nextJump(r.x) : undefined,
      t = jump ? (jump.lipX - r.x) / Math.max(r.v, 1) : Infinity;
    if (!jump || t > 0.9) return this.hud.popCue(null);
    const p = new THREE.Vector3(jump.lipX, track.heightAt(jump.lipX) + 0.9, 0).project(this.stage.camera),
      rect = this.stage.renderer.domElement.getBoundingClientRect();
    this.hud.popCue({
      t,
      sx: rect.left + ((p.x + 1) * rect.width) / 2,
      sy: rect.top + ((1 - p.y) * rect.height) / 2,
      loaded: r.preload > 0.6,
      high: !!jump.deck && r.v >= T.deckSpeed,
      window: T.popWindow,
      perfect: T.perfectPopWindow,
    });
  }
  /** World point → CSS pixels. */
  private screen(x: number, y: number, z = 0) {
    const p = new THREE.Vector3(x, y, z).project(this.stage.camera),
      rect = this.stage.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((p.x + 1) * rect.width) / 2, y: rect.top + ((1 - p.y) * rect.height) / 2 };
  }
  /** The first time Dad appears he's simply proud; after that he has advice, and keeps dropping by. */
  private startOmen(kind: OmenKind, duration: number) {
    if (kind === "proudBluegill") {
      this.omens.start(kind, duration, this.dadMet ? this.lines.pick("dad", this.depth) : DAD_FIRST);
      this.dadMet = true;
      this.dadAt = this.clock;
      this.dadIn = 30 + Math.random() * 20;
    } else {
      if (kind === "landTrout") this.raiseTrout(this.rider);
      this.omens.start(kind, duration);
      // Dad Bluegill has opinions about the Bass God's boy.
      const run = this.director;
      if (kind === "bassSon" && this.dadMet)
        setTimeout(() => {
          if (this.director !== run || this.ended) return;
          this.dadAt = -99;
          this.dad("dadSon");
        }, 6500);
    }
  }
  /** Depth milestones summon omens; their buffs and depth scale the score; fish rain pays per catch. */
  private deepWater(r: Rider, dt: number, x: number, y: number) {
    // A milestone passed while PJ is being carried waits for touchdown, so two rides can't collide.
    if (!this.carry.active && (r.state === "riding" || r.state === "air")) {
      const m = this.director.update(r.distance);
      if (m) {
        this.omensSeen++;
        this.score.award(m.bonus);
        this.hud.milestone(m.distance, m.bonus, this.director.depthMult);
        this.announce(m.omen);
        this.hud.pulse("#8ff7ff");
        this.hud.ticker(this.lines.pick("milestone", this.depth));
        this.sound.play("depth");
        this.startOmen(m.omen.kind, m.omen.duration);
      }
    }
    this.director.tick(dt);
    this.score.bonus = this.director.mult;
    const { badge } = this.director;
    this.hud.badges(this.director.depthMult, badge ? `${badge.text} · ${Math.ceil(badge.left)}s` : "");
    const caught = this.omens.update(dt, V.set(x, y, 0), (gx) => this.gen.track.heightAt(gx));
    if (caught) {
      this.score.award(caught * T.catchPoints);
      const sp = this.screen(x, y + 2);
      this.hud.floater(`${this.director.active("tackleBox") ? "SNAGGED A LURE!" : "CAUGHT ONE!"} +${caught * T.catchPoints}`, sp.x, sp.y, false);
    }
  }
  /** Big airs get a beat of slow motion at the top of the arc. */
  private checkApex(r: Rider, track: Track) {
    if (r.state !== "air" || this.apexDone || r.vy > 0) return;
    this.apexDone = true;
    const landY = track.nextJump(r.lipX)?.aim?.landY ?? track.heightAt(r.x + 5),
      fall = Math.sqrt(Math.max(0, (2 * (r.y - landY)) / airGravity(r)));
    const air = r.airTime + fall;
    if (air >= T.rocketAir && this.clock - this.rocketAt >= T.rocketCooldown && Math.random() < T.rocketChance) return this.launchRocket();
    if (air >= T.slowmoAir) {
      this.slowmo = 0.4;
      this.cam.punch(-6, 0);
    }
  }
  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const real = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    this.hitstop = Math.max(0, this.hitstop - real);
    this.slowmo = Math.max(0, this.slowmo - real);
    this.freeze = Math.max(0, this.freeze - real);
    const scale = this.hitstop > 0 ? 0 : this.freeze > 0 ? 0.15 : this.slowmo > 0 ? 0.55 : 1,
      elapsed = real * scale,
      dt = 1 / T.simHz,
      track = this.gen.track,
      r = this.rider;
    this.acc += elapsed;
    this.clock += elapsed;
    if (this.carry.active) {
      this.acc = 0;
      this.carried(r, elapsed, track);
    }
    r.strange = Math.min(2, Number(this.depth >= 2) + Number(this.depth >= 5) + Number(this.score.flow >= T.flowMax));
    while (this.acc >= dt) {
      this.prev = { x: r.x, y: r.y, pitch: r.pitch };
      const actions = this.autopilot === "tricks" ? stuntActions(r, track) : this.autopilot ? botActions(r, track) : this.input.actions();
      this.hud.lean = actions.spin;
      this.midTrick = r.trickBlend > 0;
      for (const e of step(r, actions, track, dt)) this.handle(e);
      if (r.state === "riding" || r.state === "air") this.snags.tick(dt);
      if (r.state === "riding" || r.state === "air") this.score.tick(dt, r.state === "riding", r.distance, r.wheelie);
      this.acc -= dt;
    }
    this.updateCast(r, track);
    this.hud.landSoon(r.state === "air" && !this.carry.active && r.airTime > 0.15 && timeToGround(r, track, T.trickStop + 0.1) < T.trickStop);
    this.checkApex(r, track);
    this.gen.ensure(r.x + 240);
    const tier = tierAt(r.x).name;
    if (tier !== this.tier) {
      if (this.tier) this.hud.banner(tier);
      this.tier = tier;
    }
    const k = this.acc / dt;
    let x = this.prev.x + (r.x - this.prev.x) * k,
      y = this.prev.y + (r.y - this.prev.y) * k,
      speed = r.state === "air" ? Math.hypot(r.vx, r.vy) : r.v;
    const pitch = this.prev.pitch + wrapAngle(r.pitch - this.prev.pitch) * k;
    if (this.riderView.yard) {
      this.riderView.updateYard(elapsed, (gx) => track.heightAt(gx));
      ({ x, y } = this.riderView.focus());
      speed = 0;
    } else
      this.riderView.update(
        { x, y, pitch, pumping: r.pump, airborne: r.state === "air", spinning: Math.abs(r.omega) > 1, trick: r.trick < 0 && this.carry.active && !this.carry.dropping ? HOLDING_ON : r.trick, trickBlend: r.trickBlend, wobble: r.wobble, wheelie: r.wheelie, lean: r.wheelie * r.tilt * T.wheelieAngle, cast: this.casts.rod, swim: r.gravity === T.lakeGravity },
        speed,
        elapsed,
      );
    this.deepWater(r, elapsed, x, y);
    this.playable(r, elapsed, x, track);
    this.casts.update(elapsed, x, track, this.riderView.rodTip());
    if (r.gravity === T.lakeGravity && !this.riderView.yard && Math.random() < elapsed * 14) this.fx.dust(V.set(x + 0.3, y + 1.9, 0.3), 1, { size: 0.35, spread: 0.3, rise: 2.5, life: 1.1, color: "#dffcff", alpha: 0.8 });
    this.chatter(elapsed, r);
    this.emit(elapsed, r, x, y, pitch);
    this.trail.update(V.set(x - 0.2 * Math.cos(pitch), y + 0.9, -0.1), r.state === "air" && !this.riderView.yard, this.score.flow >= T.flowMax || this.carry.active, elapsed);
    this.hud.hang(r.state === "air" && r.airTime > 0.9 && !this.carry.active ? r.airTime : null);
    this.hud.warp.update(this.carry.warp, real);
    this.fx.update(elapsed, (gx) => track.heightAt(gx));
    this.trackView.update(x);
    if (r.state === "riding") this.trackView.liftDecks(r.x, !!r.deck, elapsed);
    // Towed, the world rushes by at rocket speed but the camera stays locked tight on PJ and the ride.
    if (this.carry.warp > 0) this.cam.snap();
    this.cam.update(x, y, track.heightAt(x), this.carry.active ? Math.min(speed, 16) : speed, real, innerHeight > innerWidth, this.carry.carriedBy(this.reel));
    this.stage.renderer.domElement.style.filter = this.carry.warp > 0.01 ? `saturate(${1 + this.carry.warp * 0.8}) hue-rotate(${this.carry.warp * -35}deg) contrast(${1 + this.carry.warp * 0.15})` : "";
    const ground = track.heightAt(x);
    this.backY = Number.isNaN(this.backY) ? ground : this.backY + (ground - this.backY) * Math.min(1, real * 1.5);
    this.backdrop.update(this.stage.camera.position.x, this.backY, this.clock);
    this.stage.sun.position.set(x + 14, y + 18, 14);
    this.stage.sun.target.position.set(x, y, 0);
    this.stage.rim.position.set(x + 30, y + 12, -25);
    this.stage.rim.target.position.set(x, y + 1, 0);
    this.sound.flow = this.score.flow;
    this.sound.mood = this.carry.carriedBy(this.rocket) && this.rocket.phase !== "catch" ? "warp" : "run";
    this.sound.ride(speed, r.state === "riding", r.state === "air");
    this.hud.update(r, this.score.total, this.score.flow, this.best);
    this.hud.line(r, this.score);
    this.hud.snag(this.snags.left, this.snags.total);
    this.hud.stroke(r.stroke / T.pumpStroke);
    this.updatePopCue(r, track);
    if (this.bailClock >= 0) {
      this.bailClock += real;
      if (!this.frozen && this.bailClock > 0.35) {
        this.frozen = true;
        this.freeze = this.snagged ? 0.2 : 0.6;
        this.hud.callout(this.bailLine, "", "bad");
      }
      if (this.snagged) {
        if (this.bailClock > 1.1) this.remount();
      } else if (this.bailClock > 1.9) this.endRun(this.bailReason, this.bailLine);
    }
    if (this.quality.frame(real)) {
      this.stage.renderer.setPixelRatio(this.quality.ratio);
      this.stage.sun.castShadow = this.quality.shadows;
      this.stage.resize();
    }
    this.stage.renderer.render(this.stage.scene, this.stage.camera);
  }
}
