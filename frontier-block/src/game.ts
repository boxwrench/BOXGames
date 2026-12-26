import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { makeCity, makeBlock, elevation, dispose, type Building, type Car, type Block } from "./city";
import { FLOOR, makeRubble } from "./buildings";
import { Monster, roster, type Model } from "./monster";
import { Atmosphere } from "./atmosphere";
import { Boss, STAMP_RADIUS } from "./boss";
import { People } from "./people";
import { POWERS } from "./powers";
import { Quality } from "./quality";
import { crush, fallDir, LOT, neighbour, slideTo, type Dir } from "./topple";
import * as R from "./rules";
import { pickMissions, completeMissions, type Mission } from "./missions";
import { Sound } from "./sound";
import { FX } from "./fx";
import { makeDrone, makeOrb, type Drone, type Orb } from "./drone";
type Source = "smash" | "stomp" | "car" | "blast" | "topple" | "boss";
const UP = new T.Vector3(0, 1, 0),
  FALL_SECONDS = 0.72;
export type CalloutKind = "combo" | "rampage" | "wave" | "hurt" | "info" | "gold";
const easeOutBack = (k: number) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Game {
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(38, 1, 0.1, 700);
  renderer: T.WebGLRenderer;
  composer: EffectComposer;
  world = makeCity();
  block: Block;
  monster: Monster;
  round = R.createRound();
  sound = new Sound();
  fx = new FX();
  missions: Mission[] = [];
  missionDone = new Set<string>();
  keys = new Set<string>();
  stick = new T.Vector2();
  attackHeld = false;
  reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  attackCd = 0;
  attackDur = 0.42;
  attackT = -1;
  pendingHit = -1;
  /** Where the current smash is stepping to (zero = staying put). */
  lunge = new T.Vector2();
  stompCd = 0;
  hop = 0;
  held?: Car;
  drones: Drone[] = [];
  orbs: Orb[] = [];
  dronesSpawned = 0;
  droneTimer = 0;
  blasts: { at: T.Vector3; radius: number; t: number }[] = [];
  pendingWave = -1;
  shake = 0;
  shakeDir = new T.Vector3(1, 0, 0);
  look = new T.Vector3();
  ring: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>;
  aura = new T.PointLight("#ffffff", 0, 16, 1.6);
  hitstop = 0;
  fovKick = 0;
  hurtTime = 0;
  rampBlend = 0;
  scaleNow = 1;
  lastMulti = 1;
  highlightColor = new T.Color("#ff9a3c");
  time = 0;
  last = 0;
  lost = false;
  onUpdate = () => {};
  onEnd = () => {};
  onToast = (_s: string) => {};
  onPopup = (_n: number, _p: T.Vector3, _tier: number) => {};
  onCallout = (_text: string, _kind: CalloutKind, _sub?: string) => {};
  onExtend = (_seconds: number) => {};
  onMission = (_m: Mission) => {};
  air: Atmosphere;
  people = new People();
  private evenFrame = false;
  boss?: Boss;
  /** Seconds until Sutro Tower turns up (−1 = not coming). */
  bossIn = -1;
  onBoss = (_health: number, _max: number) => {};
  quality = new Quality(Math.min(devicePixelRatio, matchMedia("(pointer: coarse)").matches ? 1.5 : 1.75));
  /** Points along the street to where the target would fall. */
  arrow: T.Mesh<T.ShapeGeometry, T.MeshBasicMaterial>;
  constructor(
    public container: HTMLElement,
    public seed: number,
    model: Model = roster[1],
  ) {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.quality.ratio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    container.append(this.renderer.domElement);
    this.composer = new EffectComposer(this.renderer, new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new T.Vector2(256, 256), 0.5, 0.45, 1.35));
    this.composer.addPass(new OutputPass());
    const pmrem = new T.PMREMGenerator(this.renderer),
      room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    room.dispose();
    pmrem.dispose();
    this.air = new Atmosphere(this.scene);
    const shadow = matchMedia("(pointer: coarse)").matches ? 1024 : 2048;
    this.air.key.shadow.mapSize.set(shadow, shadow);
    const floor = new T.Mesh(new T.PlaneGeometry(200, 200), new T.ShadowMaterial({ opacity: 0.18 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.27;
    floor.receiveShadow = true;
    this.block = makeBlock(seed, 1);
    this.scene.add(floor, this.world.root, this.people.mesh, this.block.root, this.fx.root);
    this.fx.reduced = this.reduced;
    this.monster = new Monster(model);
    this.scene.add(this.monster.root);
    this.aura.position.y = 3;
    this.ring = new T.Mesh(
      new T.RingGeometry(1.28, 1.42, 48),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    const shape = new T.Shape([[-0.35, 0], [0.35, 0], [0.35, 3.4], [0.95, 3.4], [0, 4.8], [-0.95, 3.4], [-0.35, 3.4]].map(([x, y]) => new T.Vector2(x, y)));
    this.arrow = new T.Mesh(new T.ShapeGeometry(shape), new T.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
    this.arrow.rotation.order = "YXZ";
    this.scene.add(this.ring, this.arrow);
    this.dress();
    this.missions = pickMissions(seed);
    this.resize();
    this.camera.position.set(35 * 0.78, 37 * 0.78, 41 * 0.78);
    window.addEventListener("resize", () => this.resize());
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.attackHeld = false;
      if (this.round.state === "playing") this.pause();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.round.state === "playing") this.pause();
    });
    window.addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement).matches("button,input") && ["Space", "Enter"].includes(e.code)) return;
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === "KeyE") this.grab();
      if (e.code === "KeyR") this.stomp();
      if (e.code === "KeyF") this.rampage();
      if (e.code === "KeyP" || e.code === "Escape") this.pause();
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", (e) => {
      if (this.round.state === "playing") {
        this.attackHeld = true;
        canvas.setPointerCapture(e.pointerId);
      }
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(ev, () => (this.attackHeld = false));
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
      if (this.round.state === "playing") this.pause();
      this.onToast("The 3D city paused. Graphics connection lost.");
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.onToast("Graphics restored. Ready when you are.");
    });
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => (this.reduced = this.fx.reduced = e.matches));
    requestAnimationFrame((t) => this.loop(t));
  }
  get stats() {
    return this.monster.model.stats;
  }
  /** Grok's black armour needs a warmer glow than its body colour. */
  get glow() {
    return this.monster.model.id === "grok" ? "#ff593f" : this.monster.model.color;
  }
  dress() {
    this.ring.material.color.set(this.glow);
    this.aura.color.set(this.glow);
    this.monster.root.add(this.aura);
  }
  resize() {
    const w = this.container.clientWidth,
      h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  choose(model: Model) {
    this.monster.alive = false;
    this.scene.remove(this.monster.root);
    this.monster.root.remove(this.aura);
    dispose(this.monster.root);
    this.monster = new Monster(model);
    this.scene.add(this.monster.root);
    this.dress();
  }
  blockSeed(wave: number) {
    return wave === 1 ? this.seed : (this.seed ^ Math.imul(wave, 0x9e3779b1)) >>> 0;
  }
  reset(seed = this.seed) {
    this.seed = seed;
    this.scene.remove(this.block.root);
    dispose(this.block.root);
    this.block = makeBlock(seed, 1);
    this.scene.add(this.block.root);
    this.monster.root.position.set(0, 0, 0);
    this.monster.root.rotation.y = 0;
    this.monster.root.scale.setScalar(1);
    this.dismissBoss();
    this.air.set(this.block.district.mood);
    this.people.scatter();
    this.round = R.createRound();
    this.attackCd = this.stompCd = this.hop = this.shake = this.hitstop = this.fovKick = this.hurtTime = this.rampBlend = 0;
    this.attackT = this.pendingHit = this.pendingWave = -1;
    this.scaleNow = this.lastMulti = 1;
    this.droneTimer = this.dronesSpawned = 0;
    this.held = undefined;
    this.keys.clear();
    this.attackHeld = false;
    this.stick.set(0, 0);
    for (const d of this.drones) {
      this.scene.remove(d.mesh);
      dispose(d.mesh);
    }
    for (const o of this.orbs) {
      this.scene.remove(o.mesh);
      o.mesh.material.dispose();
    }
    this.drones = [];
    this.orbs = [];
    this.blasts = [];
    this.fx.clear();
    this.missions = pickMissions(seed);
    this.missionDone.clear();
    this.sound.music(false);
    this.onUpdate();
  }
  start() {
    this.reset();
    this.round.state = "playing";
    this.sound.unlock();
    this.sound.music(true);
    this.onCallout("WRECK IT!", "wave", "Buildings fall away from you. Aim them.");
    this.onUpdate();
  }
  pause() {
    if (this.lost && this.round.state === "paused") return;
    if (this.round.state === "playing") this.round.state = "paused";
    else if (this.round.state === "paused") this.round.state = "playing";
    this.keys.clear();
    this.stick.set(0, 0);
    this.attackHeld = false;
    this.sound.music(this.round.state === "playing");
    this.onUpdate();
  }
  finish() {
    this.sound.music(false);
    this.sound.play("end");
    this.onEnd();
  }
  forward() {
    return new T.Vector3(Math.sin(this.monster.root.rotation.y), 0, Math.cos(this.monster.root.rotation.y));
  }
  distance(b: Building, x: number, z: number) {
    return Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2));
  }
  targets() {
    const p = this.monster.root.position.clone().addScaledVector(this.forward(), this.scaleNow);
    return this.block.buildings.filter((b) => b.health > 0 && b.rise > 0.6 && this.distance(b, p.x, p.z) < this.monster.radius * this.scaleNow + 0.6);
  }
  /** Hits from the monster knock buildings away from it. */
  strike(b: Building, amount: number, source: Source = "smash") {
    const p = this.monster.root.position;
    return this.hit(b, amount, source, fallDir({ x: p.x, z: p.z }, b));
  }
  /** `dir` is the way it falls if this finishes it (none = it drops where it stands); `chain` counts dominoes. */
  hit(b: Building, amount: number, source: Source, dir?: Dir, chain = 1) {
    if (b.health <= 0) return false;
    const r = this.round;
    b.health = Math.max(0, b.health - amount);
    R.damageScore(r);
    R.addRage(r, 2.2 * this.stats.rage);
    b.shake = 0.3;
    b.flash = 1;
    if (dir) this.jolt(b, dir);
    const at = new T.Vector3(b.x, b.baseY + b.height * (0.35 + Math.random() * 0.45), b.z);
    this.fx.burst(at, b.color, 6, 0.8);
    this.fx.puff(at, "#f3eadb", 2, 1.1, 1, 0.5, 0.8, 0.6);
    this.sound.play("hit", 1 + Math.min(r.combo, 10) * 0.04);
    if (b.health > 0) return false;
    const res = R.demolish(r, b.height, b.kind);
    if (dir && b.kind !== "gas") this.topple(b, dir, chain);
    else {
      b.collapse = 0;
      const a = Math.random() * Math.PI * 2;
      b.tilt.set(Math.cos(a), Math.sin(a));
    }
    if (chain > 1) {
      R.dominoScore(r, chain);
      this.onCallout(chain > 2 ? `DOMINO ×${chain}` : "DOMINO!", "gold", chain > 3 ? "The whole street!" : "Keep them falling");
    }
    const base = new T.Vector3(b.x, b.baseY + 0.4, b.z),
      mid = new T.Vector3(b.x, b.baseY + b.height * 0.5, b.z);
    this.fx.burst(mid, b.color, 22, 1.2, 1.4);
    this.fx.burst(mid, "#fff4dc", 10, 1, 1);
    this.fx.puff(base, "#eadcc4", 14, 2.4, 2.8, 1, 1.8, 0.85);
    this.fx.flash(mid, b.kind === "golden" ? "#ffd35c" : "#ffe2b0", 2.2 + b.height * 0.22, 0.3, 1.3);
    this.fx.ring(b.x, b.z, 5, "#ff8a4c");
    this.kick(b.x, b.z, 0.32);
    this.hitstop = Math.max(this.hitstop, 0.06);
    this.fovKick = Math.max(this.fovKick, 2.2);
    this.people.bounce(b.x, b.z, 6, 6);
    this.buzz(14);
    this.sound.play("crash");
    this.sound.play("combo", r.combo);
    R.addRage(r, 12 * this.stats.rage);
    this.onPopup(res.points, new T.Vector3(b.x, b.baseY + b.height + 1, b.z), R.multiplier(r));
    this.onExtend(res.extend);
    if (source === "car") r.carKills++;
    if (b.kind === "golden") {
      this.fx.burst(mid, "#ffd35c", 40, 1.5, 1.5);
      this.fx.flash(mid, "#ffd35c", 6, 0.5, 2.5);
      this.onCallout("GOLDEN TOWER", "gold", `×3 POINTS · +${res.extend}s`);
    }
    // Lots sit 10.4 apart, so a gas blast reaches the four neighbouring buildings and can chain.
    if (b.kind === "gas") this.blasts.push({ at: base, radius: 11, t: 0.16 });
    const m = R.multiplier(r);
    if (m > this.lastMulti && m > 1) this.onCallout(m === 5 && !r.rampage ? "MAX COMBO" : `×${m} COMBO`, "combo", `${r.combo} in a row`);
    this.lastMulti = m;
    if (res.cleared) this.clearBlock();
    return true;
  }
  buzz(ms: number) {
    if (!this.reduced && !this.sound.muted) navigator.vibrate?.(ms);
  }
  /** Each hit shoves the storeys out of line, like a stack of blocks about to go. */
  jolt(b: Building, d: Dir) {
    b.tower.storeys.forEach((s, i) => {
      if (!i) return;
      const k = (i / b.floors) * 0.2 * (0.5 + Math.random());
      s.position.x = T.MathUtils.clamp(s.position.x + d.x * k, -0.55, 0.55);
      s.position.z = T.MathUtils.clamp(s.position.z + d.z * k, -0.55, 0.55);
      s.rotation.y += (Math.random() - 0.5) * 0.16;
    });
  }
  /** How far b would skid to reach its neighbour that way, or NaN if there's nothing standing in reach. */
  reach(b: Building, d: Dir) {
    const n = neighbour(b.index, d),
      other = n >= 0 ? this.block.buildings[n] : undefined;
    if (!other || other.health <= 0 || other.rise < 1) return NaN;
    return slideTo(b.height, (d.x ? b.w : b.d) / 2, (d.x ? other.w : other.d) / 2);
  }
  topple(b: Building, dir: Dir, chain: number) {
    const slide = this.reach(b, dir);
    b.topple = { dir, slide: Number.isNaN(slide) ? 1.2 : slide, t: 0, target: Number.isNaN(slide) ? -1 : neighbour(b.index, dir), chain };
    b.flash = b.highlight = 0;
    this.tint(b);
    this.sound.play("creak");
  }
  /** Tips over its front edge, skids, and breaks up on whatever it lands on. */
  fall(b: Building, dt: number) {
    const f = b.topple!,
      { dir } = f;
    f.t += dt / FALL_SECONDS;
    const k = Math.min(1, f.t),
      half = (dir.x ? b.w : b.d) / 2,
      // Stops part-way when there's a neighbour to lean on.
      angle = (f.target >= 0 ? 1.12 : Math.PI / 2) * Math.pow(k, 2.1),
      out = half + f.slide * k,
      x = b.x + dir.x * out,
      z = b.z + dir.z * out,
      q = new T.Quaternion().setFromAxisAngle(new T.Vector3(dir.z, 0, -dir.x), angle),
      back = new T.Vector3(-dir.x * half, 0, -dir.z * half).applyQuaternion(q);
    b.mesh.quaternion.copy(q);
    b.mesh.position.set(x + back.x, elevation(x) + 0.08 + back.y, z + back.z);
    if (Math.random() < dt * 40) this.fx.puff(new T.Vector3(x, elevation(x) + 0.3, z), "#eadcc4", 1, 1.7, 1.6, 0.6, 1.2, 0.8);
    if (k < 1) return;
    b.collapse = 2;
    b.mesh.visible = false;
    this.rubble(b);
    const lean = Math.sin(angle);
    for (let i = 0; i < b.floors; i++) {
      const along = (i + 0.5) * FLOOR,
        at = new T.Vector3(x + dir.x * along * lean, elevation(x) + 0.5 + along * Math.cos(angle), z + dir.z * along * lean);
      this.fx.burst(at, b.color, 8, 0.9, 1.3);
      this.fx.puff(at.setY(elevation(at.x) + 0.3), "#eadcc4", 3, 2.2, 2, 0.8, 1.6, 0.8);
    }
    const tip = b.height * lean,
      ex = x + dir.x * tip,
      ez = z + dir.z * tip;
    this.fx.ring(ex, ez, 3.5, "#fff0c8", 0.4);
    this.people.bounce(ex, ez, 7, 7);
    this.kick(ex, ez, 0.4);
    this.buzz(20);
    this.sound.play("stomp");
    // Everything in the way gets it: parked cars, the next building, and best of all, Sutro Tower.
    const inPath = (px: number, pz: number, wide: number) => {
      const a = (px - x) * dir.x + (pz - z) * dir.z,
        s = Math.abs((px - x) * dir.z) + Math.abs((pz - z) * dir.x);
      return a > -0.5 && a < tip + 1 && s < wide;
    };
    for (const c of this.block.cars) if ((c.status === "parked" || c.status === "driving") && inPath(c.mesh.position.x, c.mesh.position.z, b.w / 2 + 0.6)) this.explode(c);
    if (this.boss?.alive && inPath(this.boss.at.x, this.boss.at.z, b.w / 2 + 2)) this.hitBoss(crush(b.floors) + 3, "TIMBER!");
    if (f.target >= 0) this.hit(this.block.buildings[f.target], crush(b.floors), "topple", dir, f.chain + 1);
  }
  // ——— Sutro Tower ———
  summonBoss() {
    const p = this.monster.root.position,
      away = p.x > 0 ? -1 : 1;
    this.boss = new Boss(R.bossHealth(this.round.wave) || 20, away * 15.6, T.MathUtils.clamp(-p.z, -15.6, 15.6));
    this.scene.add(this.boss.root, ...this.boss.marks);
    this.sound.play("roar");
    this.onCallout("SUTRO TOWER WALKS", "rampage", "Drop buildings on it");
    this.onBoss(this.boss.health, this.boss.maxHealth);
  }
  dismissBoss() {
    this.bossIn = -1;
    if (!this.boss) return;
    for (const o of [this.boss.root, ...this.boss.marks]) {
      this.scene.remove(o);
      dispose(o);
    }
    this.boss = undefined;
    this.onBoss(0, 0);
  }
  hitBoss(amount: number, shout = "") {
    const b = this.boss;
    if (!b?.alive || b.phase === "arrive") return;
    const down = b.hurt(amount),
      at = b.at.clone().setY(b.at.y + 4);
    R.damageScore(this.round);
    R.addRage(this.round, 4 * this.stats.rage);
    this.fx.burst(at, "#ff4f2e", 10, 1);
    this.fx.flash(at, "#ffe2b0", 2, 0.2, 2);
    this.sound.play("hit", 0.6);
    this.kick(b.at.x, b.at.z, 0.25);
    this.hitstop = Math.max(this.hitstop, 0.05);
    this.onBoss(b.health, b.maxHealth);
    if (shout && !down) this.onCallout(shout, "gold", "Right on the antenna");
    if (!down) return;
    const n = R.bossScore(this.round);
    this.hitstop = 0.18;
    this.fovKick = 5;
    this.sound.play("creak");
    this.sound.play("wave");
    this.onPopup(n, at, R.multiplier(this.round));
    this.onExtend(R.BOSS_SECONDS);
    this.onCallout("SUTRO IS DOWN", "gold", `+${n.toLocaleString("en-US")} · +${R.BOSS_SECONDS}s · No signal`);
  }
  updateBoss(dt: number) {
    if (this.bossIn > 0) {
      this.bossIn -= dt;
      if (this.bossIn <= 0) this.summonBoss();
    }
    const b = this.boss;
    if (!b) return;
    const p = this.monster.root.position,
      event = b.update(dt, p);
    if (event === "aim") this.sound.play("tick");
    else if (event === "gone") {
      this.fx.puff(b.at, "#eadcc4", 16, 3, 5, 1, 2, 0.8);
      this.fx.burst(b.at.clone().setY(b.at.y + 1), "#ff4f2e", 40, 1.6, 1.6);
      this.fx.burst(b.at.clone().setY(b.at.y + 1), "#fff6ea", 30, 1.6, 1.6);
      this.people.bounce(b.at.x, b.at.z, 14, 9);
      this.kick(b.at.x, b.at.z, 0.8);
      this.buzz(60);
      this.sound.play("boom");
      this.dismissBoss();
    } else if (event === "stamp" || event === "land") {
      const at = event === "stamp" ? b.aim : b.at;
      this.fx.ring(at.x, at.z, STAMP_RADIUS + 1, "#ff6a3d", 0.5);
      this.fx.puff(at, "#e9dcc4", 12, 2.2, 3, 0.5, 1.3, 0.8);
      this.people.bounce(at.x, at.z, 8, 7);
      this.kick(at.x, at.z, 0.5);
      this.sound.play("stomp");
      if (event === "stamp") {
        // It isn't careful. Lure it next to something you want gone.
        for (const x of this.block.buildings) if (x.health > 0 && this.distance(x, at.x, at.z) < STAMP_RADIUS - 0.8) this.hit(x, 2, "boss", fallDir({ x: b.at.x, z: b.at.z }, x));
        if (Math.hypot(p.x - at.x, p.z - at.z) < STAMP_RADIUS && this.hop <= 0) this.zap(p.clone().setY(p.y + 3), 3, "STAMPED ON");
      }
    }
  }
  clearBlock() {
    const seconds = R.clearSeconds(this.round.wave),
      bonus = R.clearWave(this.round);
    this.onCallout("BLOCK CLEARED", "wave", `+${bonus.toLocaleString("en-US")} · +${seconds}s`);
    this.onExtend(seconds);
    this.pendingWave = 1.8;
    this.hitstop = 0.14;
    this.sound.play("wave");
  }
  spawnBlock() {
    this.held = undefined;
    this.scene.remove(this.block.root);
    dispose(this.block.root);
    this.block = makeBlock(this.blockSeed(this.round.wave), this.round.wave);
    this.block.buildings.forEach((b, i) => {
      b.rise = -i * 0.045;
      b.mesh.visible = false;
    });
    this.scene.add(this.block.root);
    this.air.set(this.block.district.mood);
    this.people.scatter();
    if (!this.boss && R.bossHealth(this.round.wave)) this.bossIn = 9;
    this.onCallout(this.block.district.name, "wave", this.block.district.line);
    this.sound.play("rise");
    this.kick(0, 0, 0.3);
  }
  smash() {
    if (this.attackCd > 0 || this.pendingHit >= 0 || this.round.state !== "playing") return;
    this.attackDur = this.attackCd = this.round.rampage > 0 ? 0.28 : 0.42;
    this.face();
    this.attackT = 0;
    this.pendingHit = this.attackDur * 0.34;
    this.sound.play("swing");
  }
  /** With nothing in front of the fists, turn to the nearest thing worth hitting and step toward it. */
  face() {
    this.lunge.set(0, 0);
    if (this.targets().length) return;
    const p = this.monster.root.position,
      // Rampage powers reach much further than fists, so never waste one on an empty street.
      reach = this.monster.radius * this.scaleNow + (this.round.rampage > 0 ? 9 : 4.2),
      near = this.block.buildings.filter((b) => b.health > 0 && b.rise > 0.6 && this.distance(b, p.x, p.z) < reach).sort((a, b) => this.distance(a, p.x, p.z) - this.distance(b, p.x, p.z))[0],
      at = this.boss?.alive && Math.hypot(this.boss.at.x - p.x, this.boss.at.z - p.z) < 5 ? this.boss.at : near;
    if (!at) return;
    this.monster.root.rotation.y = Math.atan2(at.x - p.x, at.z - p.z);
    this.lunge.set(at.x - p.x, at.z - p.z);
  }
  /** The slam lands a beat after the button, in sync with the fists coming down. */
  land() {
    const r = this.round,
      s = this.scaleNow,
      p = this.monster.root.position,
      impact = p.clone().addScaledVector(this.forward(), 1.7 * s),
      hits = this.targets(),
      damage = this.stats.damage * (r.rampage > 0 ? 2 : 1);
    hits.forEach((b) => this.strike(b, damage));
    let swatted = false;
    if (this.boss?.alive && Math.hypot(this.boss.at.x - impact.x, this.boss.at.z - impact.z) < 2.6 * s + 1) {
      this.hitBoss(damage);
      swatted = true;
    }
    if (r.rampage > 0) {
      this.sound.play("beam");
      POWERS[this.monster.model.id].fire(this);
      if (this.boss?.alive && Math.hypot(this.boss.at.x - p.x, this.boss.at.z - p.z) < 13) this.hitBoss(1);
    }
    this.people.bounce(impact.x, impact.z, 3.4 * s, 6);
    for (const d of this.drones)
      if (d.dying < 0 && Math.hypot(d.mesh.position.x - impact.x, d.mesh.position.z - impact.z) < 2.4 * s + 0.6) {
        this.killDrone(d);
        swatted = true;
      }
    const chest = impact.clone().setY(p.y + this.monster.model.height * 0.6 * s);
    for (const o of this.orbs) if (!o.reflected && o.mesh.position.distanceTo(chest) < 3.2 * s) this.reflect(o);
    impact.y = elevation(impact.x) + 0.2;
    if (hits.length || swatted) {
      this.kick(impact.x, impact.z, 0.12);
      this.fx.ring(impact.x, impact.z, 2.4, "#fff0c8", 0.35);
    } else this.fx.puff(impact, "#e9dcc4", 3, 1, 1, 0.4, 0.8, 0.6);
  }
  stomp() {
    if (this.stompCd > 0 || this.round.state !== "playing") return;
    const r = this.round,
      p = this.monster.root.position,
      radius = 7.6 * (r.rampage > 0 ? 1.25 : 1);
    this.stompCd = this.stats.stomp;
    this.hop = 0.6;
    this.sound.play("stomp");
    this.fx.ring(p.x, p.z, radius + 0.9, this.glow, 0.7);
    this.fx.ring(p.x, p.z, radius * 0.8, "#fff1d0", 0.5);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      this.fx.puff(new T.Vector3(p.x + Math.cos(a) * 2, p.y + 0.2, p.z + Math.sin(a) * 2), "#e9dcc4", 1, 2, 3, 0.4, 1.4, 0.8);
    }
    this.fx.burst(p.clone().setY(p.y + 0.5), "#d6c3a0", 20, 1);
    this.kick(p.x - 1, p.z - 1, 0.7);
    this.hitstop = Math.max(this.hitstop, 0.08);
    this.fovKick = Math.max(this.fovKick, 3);
    const before = r.destroyed;
    this.block.buildings.filter((b) => Math.hypot(b.x - p.x, b.z - p.z) <= radius).forEach((b) => this.strike(b, 3, "stomp"));
    if (this.boss?.alive && Math.hypot(this.boss.at.x - p.x, this.boss.at.z - p.z) <= radius) this.hitBoss(3);
    this.people.bounce(p.x, p.z, radius + 2, 9);
    this.buzz(30);
    r.bestStomp = Math.max(r.bestStomp, r.destroyed - before);
    for (const d of this.drones) if (d.dying < 0 && Math.hypot(d.mesh.position.x - p.x, d.mesh.position.z - p.z) <= radius) this.killDrone(d);
    for (const o of this.orbs) if (!o.reflected && Math.hypot(o.mesh.position.x - p.x, o.mesh.position.z - p.z) <= radius) o.life = 99;
  }
  rampage() {
    const r = this.round;
    if (!R.startRampage(r)) {
      if (r.state === "playing" && r.rampage <= 0) this.onToast("Rage isn’t full yet. Break more things.");
      return;
    }
    const p = this.monster.root.position;
    this.stompCd = 0;
    this.lastMulti = R.multiplier(r);
    this.hitstop = 0.12;
    this.fovKick = 4;
    this.fx.ring(p.x, p.z, 11, this.glow, 0.8);
    this.fx.flash(p.clone().setY(p.y + 3), this.glow, 3.5, 0.35, 2.5);
    this.kick(p.x - 1, p.z, 0.5);
    this.sound.play("rampage");
    this.onCallout("RAMPAGE!", "rampage", `${POWERS[this.monster.model.id].name} on every smash · ×2 score`);
  }
  grab() {
    if (this.round.state !== "playing") return;
    const p = this.monster.root.position;
    if (this.held) {
      const car = this.held,
        f = this.forward();
      // Aim at whatever sits most squarely ahead: a building or a drone.
      const score = (x: number, z: number) => {
        const dx = x - p.x,
          dz = z - p.z,
          d = Math.hypot(dx, dz);
        return d - (8 * (dx * f.x + dz * f.z)) / (d || 1);
      };
      const candidates: { s: number; at: T.Vector3 }[] = [
        ...this.block.buildings.filter((b) => b.health > 0).map((b) => ({ s: score(b.x, b.z), at: new T.Vector3(b.x, b.baseY + b.height * 0.5, b.z) })),
        ...this.drones.filter((d) => d.dying < 0).map((d) => ({ s: score(d.mesh.position.x, d.mesh.position.z) - 3, at: d.mesh.position.clone() })),
        ...(this.boss?.alive ? [{ s: score(this.boss.at.x, this.boss.at.z) - 4, at: this.boss.at.clone().setY(this.boss.at.y + 5) }] : []),
      ].sort((a, b) => a.s - b.s);
      const dest = candidates[0]?.at ?? p.clone().addScaledVector(f, 12);
      car.velocity.copy(dest).sub(car.mesh.position).divideScalar(0.8);
      car.velocity.y += (18 * 0.8) / 2;
      car.status = "flying";
      car.life = 0;
      this.held = undefined;
      this.sound.play("throw");
      return;
    }
    const car = this.block.cars
      .filter((c) => (c.status === "parked" || c.status === "driving") && c.mesh.position.distanceTo(p) < this.stats.grab * this.scaleNow)
      .sort((a, b) => a.mesh.position.distanceTo(p) - b.mesh.position.distanceTo(p))[0];
    if (!car) {
      this.onToast("Get closer to a car");
      return;
    }
    this.held = car;
    car.status = "held";
    car.start.copy(car.mesh.position);
    car.life = 0;
    this.sound.play("pickup");
  }
  explosion(at: T.Vector3, radius: number, damage: number, source: Source) {
    const up = at.clone().setY(at.y + 1.2);
    this.fx.flash(up, "#ffb347", Math.min(5, radius * 0.8), 0.4, 2.6);
    this.fx.puff(at, "#ff7a2a", 10, 1.6, radius * 0.5, 1.6, 0.7, 0.9);
    this.fx.puff(at, "#6b625a", 10, 2.2, radius * 0.5, 2, 2.2, 0.55);
    this.fx.burst(up, "#3b3b3b", 14, 1.3);
    this.fx.ring(at.x, at.z, radius, "#ffb347");
    this.kick(at.x, at.z, 0.45);
    this.hitstop = Math.max(this.hitstop, 0.07);
    this.sound.play("boom");
    for (const d of this.drones) if (d.dying < 0 && d.mesh.position.distanceTo(at) <= radius + 2) this.killDrone(d);
    this.block.buildings.filter((b) => b.health > 0 && Math.hypot(b.x - at.x, b.z - at.z) <= radius).forEach((b) => this.hit(b, damage, source, source === "car" ? fallDir({ x: at.x, z: at.z }, b) : undefined));
    this.people.bounce(at.x, at.z, radius + 2, 10);
  }
  explode(car: Car) {
    car.status = "gone";
    car.mesh.visible = false;
    this.round.score += 75;
    this.explosion(car.mesh.position.clone(), this.stats.blast, 4, "car");
  }
  kick(x: number, z: number, amount: number) {
    if (this.reduced) return;
    this.shake = Math.max(this.shake, amount);
    this.shakeDir.set(this.monster.root.position.x - x, 0, this.monster.root.position.z - z).normalize();
    if (!this.shakeDir.lengthSq()) this.shakeDir.set(1, 0, 0);
  }
  spawnDrone() {
    const d = makeDrone(),
      p = this.monster.root.position,
      a = Math.random() * Math.PI * 2;
    d.angle = a;
    d.mesh.position.set(p.x + Math.cos(a) * 26, 12, p.z + Math.sin(a) * 26);
    d.cooldown = 2.4 + Math.random();
    this.scene.add(d.mesh);
    this.drones.push(d);
    this.droneTimer = 4.5;
    if (!this.dronesSpawned++) this.onCallout("DRONES INBOUND", "info", "Smash them, or swat their shots back");
  }
  killDrone(d: Drone, reflected = false) {
    if (d.dying >= 0) return;
    const r = this.round,
      at = d.mesh.position.clone();
    d.dying = 0;
    d.velocity.set((Math.random() - 0.5) * 6, 5, (Math.random() - 0.5) * 6);
    d.spin.set((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16);
    const n = R.droneScore(r);
    R.addRage(r, 10 * this.stats.rage);
    this.fx.flash(at, "#ffe0a0", 2, 0.25, 2.4);
    this.fx.burst(at, "#f2b632", 8, 0.7);
    this.sound.play("pop");
    this.onPopup(n, at.setY(at.y + 1), R.multiplier(r));
    this.onExtend(R.droneSeconds(r.wave));
    if (reflected) this.onCallout("RETURN TO SENDER", "info");
  }
  reflect(o: Orb) {
    const target = this.drones
      .filter((d) => d.dying < 0)
      .sort((a, b) => a.mesh.position.distanceTo(o.mesh.position) - b.mesh.position.distanceTo(o.mesh.position))[0];
    o.reflected = true;
    o.life = 0;
    o.mesh.material.color.set(this.glow).multiplyScalar(2.6);
    if (target) o.velocity.copy(target.mesh.position).sub(o.mesh.position).normalize().multiplyScalar(20);
    else o.velocity.multiplyScalar(-1.8);
    this.fx.flash(o.mesh.position, "#ffffff", 1.2, 0.15, 3);
    this.sound.play("pickup");
  }
  zap(at: T.Vector3, seconds = R.HURT_SECONDS, shout = "ZAPPED") {
    if (!R.hurt(this.round, seconds)) {
      this.fx.flash(at, this.glow, 1.4, 0.2);
      return;
    }
    this.hurtTime = 1;
    this.lastMulti = 1;
    this.kick(at.x, at.z, 0.4);
    this.fx.flash(at, "#ff3b2f", 2.6, 0.3, 2.6);
    this.fx.burst(at, "#ff6a3d", 10, 0.6);
    this.sound.play("zap");
    this.onExtend(-seconds);
    this.buzz(45);
    this.onCallout(shout, "hurt", `−${seconds}s · combo lost`);
  }
  updateDrones(dt: number) {
    const r = this.round,
      p = this.monster.root.position,
      alive = this.drones.filter((d) => d.dying < 0).length,
      max = r.wave <= 1 ? (r.elapsed > 12 ? 1 : 0) + (r.elapsed > 32 ? 1 : 0) : Math.min(5, r.wave + 1);
    this.droneTimer -= dt;
    if (alive < max && this.droneTimer <= 0 && this.pendingWave < 0) this.spawnDrone();
    this.drones = this.drones.filter((d, i) => {
      const m = d.mesh.position;
      if (d.dying >= 0) {
        d.dying += dt;
        d.velocity.y -= 20 * dt;
        m.addScaledVector(d.velocity, dt);
        d.body.rotation.x += d.spin.x * dt;
        d.body.rotation.z += d.spin.z * dt;
        if (Math.random() < dt * 30) this.fx.puff(m, "#4a4440", 1, 0.8, 0.2, 0.5, 0.8, 0.6);
        if (m.y > elevation(m.x) + 0.3 && d.dying < 2.5) return true;
        this.fx.flash(m, "#ffb347", 1.6, 0.25);
        this.fx.burst(m, "#2b3238", 10, 0.6);
        this.scene.remove(d.mesh);
        dispose(d.mesh);
        return false;
      }
      d.angle += dt * 0.4;
      const target = new T.Vector3(
        T.MathUtils.clamp(p.x + Math.cos(d.angle) * 8.5, -24, 24),
        6.6 + Math.sin(this.time * 2.3 + i) * 0.35,
        T.MathUtils.clamp(p.z + Math.sin(d.angle) * 8.5, -24, 24),
      ).sub(m);
      const len = target.length();
      if (len > 0.01) m.addScaledVector(target, Math.min(1, (4.2 * dt) / len));
      d.mesh.lookAt(p.x, m.y, p.z);
      d.body.rotation.z = Math.sin(this.time * 3 + i) * 0.08;
      d.rotors.forEach((rt) => (rt.rotation.y += dt * 40));
      d.cooldown -= dt;
      const charge = d.cooldown < 0.8 ? 1 - d.cooldown / 0.8 : 0;
      d.eye.color.set("#ff3b2f").multiplyScalar(2 + charge * 6 + (charge ? Math.sin(this.time * 40) * 1.5 : 0));
      if (d.cooldown <= 0) {
        d.cooldown = 2.8 + Math.random() * 1.4;
        const from = d.mesh.localToWorld(new T.Vector3(0, -0.05, 0.7)),
          aim = p.clone().setY(p.y + this.monster.model.height * 0.55 * this.scaleNow),
          orb = makeOrb(from, aim.sub(from).normalize().multiplyScalar(9));
        this.scene.add(orb.mesh);
        this.orbs.push(orb);
        this.sound.play("fire");
      }
      return true;
    });
    this.orbs = this.orbs.filter((o) => {
      o.life += dt;
      const q = o.mesh.position;
      q.addScaledVector(o.velocity, dt);
      o.mesh.scale.setScalar(1 + Math.sin(o.life * 30) * 0.15);
      if (Math.random() < dt * 40) this.fx.puff(q, o.reflected ? this.glow : "#ff6a3d", 1, 0.5, 0.05, 0, 0.35, 0.7);
      let done = false;
      if (!o.reflected) {
        if (
          Math.hypot(q.x - p.x, q.z - p.z) < this.monster.radius * this.scaleNow + 0.35 &&
          q.y > p.y &&
          q.y < p.y + this.monster.model.height * this.scaleNow + 0.3
        ) {
          this.zap(q.clone());
          done = true;
        }
      } else
        for (const d of this.drones)
          if (d.dying < 0 && d.mesh.position.distanceTo(q) < 1.4) {
            this.killDrone(d, true);
            done = true;
            break;
          }
      if (!done && (q.y < elevation(q.x) + 0.1 || o.life > 4)) {
        this.fx.puff(q, "#ff8a4c", 3, 0.8, 0.5, 0.5, 0.5, 0.8);
        this.fx.flash(q, "#ff6a3d", 0.8, 0.18);
        done = true;
      }
      if (done) {
        this.scene.remove(o.mesh);
        o.mesh.material.dispose();
      }
      return !done;
    });
  }
  updateCars(dt: number) {
    const p = this.monster.root.position;
    for (const car of this.block.cars) {
      const m = car.mesh.position;
      if (car.status === "driving") {
        const ahead = car.axis === "z" ? (p.z - m.z) * car.dir : (p.x - m.x) * car.dir;
        car.panic = Math.max(0, car.panic - dt);
        // Drivers who see a kaiju ahead slam it into reverse.
        if (Math.hypot(p.x - m.x, p.z - m.z) < 6 && ahead > 0 && !car.panic) {
          car.dir = car.dir > 0 ? -1 : 1;
          car.panic = 1.6;
        }
        const v = car.speed * (car.panic ? 2.4 : 1) * car.dir * dt;
        if (car.axis === "z") {
          m.z += v;
          if (Math.abs(m.z) > 23.5) m.z = -Math.sign(m.z) * 23.5;
        } else {
          m.x += v;
          if (Math.abs(m.x) > 23.5) m.x = -Math.sign(m.x) * 23.5;
          m.y = elevation(m.x);
        }
        const yaw = car.axis === "z" ? (car.dir > 0 ? 0 : Math.PI) : car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        car.mesh.rotation.y += turn(yaw - car.mesh.rotation.y) * Math.min(1, dt * 9);
      } else if (car.status === "held") {
        car.life += dt;
        const dest = p.clone().addScaledVector(this.forward(), 0.7 * this.scaleNow);
        dest.y += this.monster.model.height * 0.93 * this.scaleNow;
        m.lerpVectors(car.start, dest, 1 - Math.pow(1 - Math.min(1, car.life / 0.22), 3));
        car.mesh.rotation.z = Math.sin(this.time * 6) * 0.1;
      } else if (car.status === "flying") {
        car.life += dt;
        car.velocity.y -= 18 * dt;
        m.addScaledVector(car.velocity, dt);
        car.mesh.rotation.x += 8 * dt;
        car.mesh.rotation.z += 3 * dt;
        if (Math.random() < dt * 30) this.fx.puff(m, "#f3eadb", 1, 0.6, 0.1, 0, 0.5, 0.5);
        const drone = this.drones.find((d) => d.dying < 0 && d.mesh.position.distanceTo(m) < 1.8);
        if (drone) this.killDrone(drone);
        const tower = !!this.boss?.alive && Math.hypot(this.boss.at.x - m.x, this.boss.at.z - m.z) < 2.2 && m.y < 15;
        if (tower) this.hitBoss(4, "DIRECT HIT");
        if (
          drone ||
          tower ||
          m.y <= elevation(m.x) + 0.35 ||
          car.life > 3 ||
          this.block.buildings.some((b) => b.health > 0 && this.distance(b, m.x, m.z) < 0.55 && m.y < b.baseY + b.height + 0.4)
        )
          this.explode(car);
      }
    }
  }
  tint(b: Building) {
    const f = b.flash * 0.38,
      h = b.highlight * 0.28,
      c = this.highlightColor;
    b.tower.material.userData.damage.value = b.health > 0 ? 1 - b.health / b.maxHealth : 1;
    b.tower.material.emissive.setRGB(f + h * c.r, f + h * c.g, f + h * c.b);
  }
  rubble(b: Building) {
    const heap = makeRubble(b.w, b.d, b.color, this.block.rubble);
    heap.position.set(b.x, b.baseY, b.z);
    this.block.root.add(heap);
  }
  updateBuildings(dt: number) {
    const target = this.round.state === "playing" ? this.targets()[0] : undefined;
    this.point(target);
    for (const b of this.block.buildings) {
      if (b.collapse >= 2) continue;
      if (b.rise < 1) {
        const was = b.rise;
        b.rise = Math.min(1, b.rise + dt / 0.9);
        if (b.rise <= 0) continue;
        b.mesh.visible = true;
        b.mesh.position.y = b.baseY - (b.height + 1) * (1 - easeOutBack(b.rise));
        const base = new T.Vector3(b.x, b.baseY + 0.2, b.z);
        if (was <= 0) this.fx.puff(base, "#eadcc4", 8, 2, 2.4, 0.6, 1.2, 0.8);
        if (b.rise < 0.7 && Math.random() < dt * 6) this.fx.puff(base, "#eadcc4", 1, 1.6, 2, 0.5, 1, 0.6);
      }
      if (b.topple) {
        this.fall(b, dt);
        continue;
      }
      if (b.collapse >= 0) {
        b.collapse += dt;
        const c = Math.min(1, b.collapse),
          e = c * c;
        b.mesh.position.y = b.baseY - (b.height + 0.6) * e;
        b.mesh.position.x = b.x + Math.sin(this.time * 60) * 0.07 * (1 - c);
        b.mesh.rotation.x = b.tilt.y * 0.35 * c;
        b.mesh.rotation.z = b.tilt.x * 0.35 * c;
        if (c < 0.85 && Math.random() < dt * 34)
          this.fx.puff(
            new T.Vector3(b.x + (Math.random() - 0.5) * b.w, b.baseY + 0.3, b.z + (Math.random() - 0.5) * b.d),
            "#e6d8c0",
            1,
            1.7,
            1.8,
            0.7,
            1.5,
            0.8,
          );
        if (c < 0.9 && Math.random() < dt * 26)
          this.fx.burst(new T.Vector3(b.x, b.mesh.position.y + b.height, b.z), b.color, 1, 0.4);
        if (c >= 1) {
          b.collapse = 2;
          b.mesh.visible = false;
          this.rubble(b);
          this.fx.puff(new T.Vector3(b.x, b.baseY + 0.3, b.z), "#e6d8c0", 5, 2.2, 2.4, 0.4, 1.6, 0.7);
        }
        continue;
      }
      b.shake = Math.max(0, b.shake - dt);
      const dmg = 1 - b.health / b.maxHealth,
        wobble = this.reduced || !b.shake ? 0 : Math.sin(b.shake * 80) * 0.05;
      b.mesh.rotation.z = wobble;
      b.mesh.position.x = b.x;
      b.flash = Math.max(0, b.flash - dt * 7);
      const goal = b === target ? 0.55 + 0.45 * Math.sin(this.time * 9) : 0;
      b.highlight += (goal - b.highlight) * Math.min(1, dt * 14);
      this.tint(b);
      if (dmg > 0.3 && !this.reduced && Math.random() < dt * 5 * dmg)
        this.fx.puff(new T.Vector3(b.x, b.mesh.position.y + b.height * b.mesh.scale.y, b.z), "#7d7672", 1, 1, 0.3, 1.3, 1.8, 0.45);
      if (b.kind === "golden" && Math.random() < dt * 6)
        this.fx.puff(new T.Vector3(b.x + (Math.random() - 0.5) * b.w, b.baseY + Math.random() * b.height, b.z + (Math.random() - 0.5) * b.d), "#ffe07a", 1, 0.35, 0.2, 0.6, 0.8, 0.9);
    }
  }
  /** Shows which way the target will go: gold if it reaches a neighbour, faint if it only blocks the street. */
  point(b?: Building) {
    const m = this.arrow.material;
    let goal = 0;
    if (b && b.kind !== "gas") {
      const p = this.monster.root.position,
        d = fallDir({ x: p.x, z: p.z }, b),
        hits = !Number.isNaN(this.reach(b, d)),
        half = (d.x ? b.w : b.d) / 2 + 0.5;
      this.arrow.position.set(b.x + d.x * half, elevation(b.x + d.x * (half + 2.4)) + 0.32, b.z + d.z * half);
      this.arrow.rotation.set(-Math.PI / 2, Math.atan2(-d.x, -d.z), 0);
      m.color.set(hits ? "#ffd23f" : "#ffffff");
      goal = hits ? 0.75 + Math.sin(this.time * 9) * 0.2 : 0.3;
    }
    m.opacity += (goal - m.opacity) * 0.25;
    this.arrow.visible = m.opacity > 0.02;
  }
  move(dt: number) {
    const sx =
        Number(this.keys.has("KeyD") || this.keys.has("ArrowRight")) -
        Number(this.keys.has("KeyA") || this.keys.has("ArrowLeft")) +
        this.stick.x,
      sy =
        Number(this.keys.has("KeyS") || this.keys.has("ArrowDown")) -
        Number(this.keys.has("KeyW") || this.keys.has("ArrowUp")) +
        this.stick.y;
    const v = new T.Vector2(sx + sy, sy - sx);
    // Not steering: a smash that's out of reach carries the monster to its target.
    if (v.lengthSq() < 0.01 && this.attackCd > 0 && !this.targets().length) v.copy(this.lunge);
    if (v.lengthSq() < 0.01) return false;
    v.normalize();
    const p = this.monster.root.position,
      step = this.stats.speed * (this.held ? 0.8 : 1) * (this.round.rampage > 0 ? 1.2 : 1) * dt,
      n = Math.ceil(step / 0.15),
      r = this.monster.radius * this.scaleNow;
    const overlaps = (b: Building, x: number, z: number) => {
      const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2 - 0.22),
        dz = Math.max(0, Math.abs(z - b.z) - b.d / 2 - 0.22);
      return (dx * dx) / (r * r) + (dz * dz) / (r * r * 0.75) < 1;
    };
    const solid = this.block.buildings.filter((b) => b.health > 0 && b.rise > 0.2),
      // A block that rises (or a rampage growth spurt) around the monster must not trap it.
      inside = new Set(solid.filter((b) => overlaps(b, p.x, p.z))),
      blocked = (x: number, z: number) => solid.some((b) => !inside.has(b) && overlaps(b, x, z));
    for (let i = 0; i < n; i++) {
      const x = T.MathUtils.clamp(p.x + (v.x * step) / n, -22, 22);
      if (!blocked(x, p.z)) p.x = x;
      const z = T.MathUtils.clamp(p.z + (v.y * step) / n, -22, 22);
      if (!blocked(p.x, z)) p.z = z;
    }
    const angle = Math.atan2(v.x, v.y);
    this.monster.root.rotation.y += turn(angle - this.monster.root.rotation.y) * Math.min(1, dt * 14);
    return true;
  }
  loop(now: number) {
    requestAnimationFrame((t) => this.loop(t));
    const raw = Math.min((now - (this.last || now)) / 1000, 0.25);
    this.last = now;
    if (this.lost) return;
    // Hit-stop: a few frozen frames sell the weight of a demolition.
    const frozen = this.hitstop > 0;
    this.hitstop = Math.max(0, this.hitstop - raw);
    const elapsed = frozen ? 0 : raw,
      dt = Math.min(elapsed, 0.04),
      r = this.round,
      playing = r.state === "playing";
    let moving = false;
    if (playing) {
      if (this.pendingWave > 0) {
        this.pendingWave -= elapsed;
        if (this.pendingWave <= 0) {
          this.pendingWave = -1;
          this.spawnBlock();
        }
      } else {
        const before = r.seconds;
        R.tick(r, elapsed);
        if (Math.ceil(r.seconds) < Math.ceil(before) && r.seconds <= 5 && r.seconds > 0) this.sound.play("tick");
        if (before > 10 && r.seconds <= 10 && r.seconds > 0) this.onCallout("10 SECONDS", "hurt", "Break something. Buy time.");
      }
      if (r.state === "ended") {
        this.finish();
      } else {
        this.attackCd = Math.max(0, this.attackCd - elapsed);
        this.stompCd = Math.max(0, this.stompCd - elapsed);
        this.hop = Math.max(0, this.hop - dt);
        // Attack timing runs on the same clock as its cooldown, so slow frames can't skip the slam.
        if (this.attackT >= 0) {
          this.attackT += elapsed;
          if (this.attackT > this.attackDur) this.attackT = -1;
        }
        if (this.pendingHit >= 0) {
          this.pendingHit -= elapsed;
          if (this.pendingHit < 0) {
            this.pendingHit = -1;
            this.land();
          }
        }
        moving = this.move(dt);
        if (this.keys.has("Space") || this.attackHeld) this.smash();
        this.updateCars(dt);
        this.updateDrones(dt);
        this.updateBoss(dt);
        this.blasts = this.blasts.filter((b) => {
          b.t -= dt;
          if (b.t > 0) return true;
          this.explosion(b.at, b.radius, 4, "blast");
          return false;
        });
        for (const m of completeMissions(r, this.missions, this.missionDone)) {
          this.sound.play("mission");
          this.onMission(m);
        }
        const multi = R.multiplier(r);
        if (multi < this.lastMulti) this.lastMulti = multi;
        this.sound.intensity = r.rampage > 0 ? 3 : R.comboMultiplier(r) >= 3 ? 2 : 1;
      }
    }
    const p = this.monster.root.position;
    if (r.state !== "paused") {
      this.time += dt;
      this.updateBuildings(dt);
      this.people.update(dt, this.time, p, this.block.buildings);
      this.fx.update(dt);
      this.shake = Math.max(0, this.shake - raw);
      this.hurtTime = Math.max(0, this.hurtTime - dt * 2.5);
      this.rampBlend += ((r.rampage > 0 ? 1 : 0) - this.rampBlend) * Math.min(1, dt * 6);
      this.scaleNow = 1 + 0.3 * this.rampBlend;
      this.monster.root.scale.setScalar(this.scaleNow);
      this.aura.intensity = this.rampBlend * (26 + Math.sin(this.time * 12) * 8);
      if (r.rampage > 0 && Math.random() < dt * 25) {
        const a = Math.random() * Math.PI * 2;
        this.fx.puff(new T.Vector3(p.x + Math.cos(a) * 1.6, p.y + 0.3, p.z + Math.sin(a) * 1.6), this.glow, 1, 1.1, 0.6, 1.8, 0.8, 0.55);
      }
      p.y = elevation(p.x) + (this.reduced ? 0 : Math.sin((1 - this.hop / 0.6) * Math.PI) * 0.65);
      this.monster.update(dt, this.time, moving, this.attackT, this.attackDur, this.reduced, this.rampBlend, this.hurtTime);
      if (this.monster.stepped && playing) {
        const side = this.forward().applyAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2).multiplyScalar(this.monster.lastSide * 0.6);
        this.fx.puff(p.clone().add(side).setY(p.y + 0.15), "#e9dcc4", 2, 0.9 * this.scaleNow, 0.8, 0.3, 0.8, 0.6);
        this.sound.play("step", 1 - this.rampBlend * 0.3);
        if (r.rampage > 0) this.kick(p.x - 1, p.z, 0.1);
      }
    }
    this.ring.position.set(p.x, elevation(p.x) + 0.14, p.z);
    this.ring.scale.setScalar(this.scaleNow * (1 + Math.sin(this.time * 4) * 0.03));
    this.ring.material.opacity = 0.55 + this.rampBlend * 0.4;
    const scale =
      (r.state === "ready" ? (innerWidth < 760 ? 1.3 : 1.1) : this.camera.aspect < 0.8 ? 0.76 : 0.63) * (1 + 0.12 * this.rampBlend + (this.boss ? 0.24 : 0));
    // Lean toward Sutro Tower so it stays in the picture.
    const focus = this.boss ? p.clone().lerp(this.boss.at, 0.38) : p,
      desired = new T.Vector3(35, 37, 41).multiplyScalar(scale).add(new T.Vector3(focus.x * 0.9, 0, focus.z * 0.9));
    this.camera.position.lerp(desired, 1 - Math.exp(-raw * 5));
    this.look.lerp(new T.Vector3(focus.x, r.state === "ready" ? 2.5 : this.boss ? 3 : 0.6, focus.z + (r.state === "ready" ? -6 : 0)), 1 - Math.exp(-raw * 5));
    this.camera.lookAt(this.look);
    if (!this.reduced && r.state !== "paused") {
      this.camera.position.addScaledVector(this.shakeDir, Math.sin(this.shake * 38) * this.shake * 1.6);
      this.camera.position.y += Math.cos(this.shake * 47) * this.shake * 0.6;
    }
    this.fovKick *= Math.exp(-raw * 7);
    const fov = 38 - (this.reduced ? 0 : this.fovKick);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.air.update(raw, this.camera.position);
    if (r.state === "playing" && this.quality.frame(raw)) {
      this.renderer.setPixelRatio(this.quality.ratio);
      this.air.key.castShadow = this.quality.shadows;
      this.resize();
    }
    // Shadows every other frame: half the work, and nobody can tell.
    this.renderer.shadowMap.needsUpdate = this.air.key.castShadow && (this.evenFrame = !this.evenFrame);
    this.composer.render();
    this.onUpdate();
  }
}
