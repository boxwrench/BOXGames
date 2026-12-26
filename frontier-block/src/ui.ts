import * as T from "three";
import { Game } from "./game";
import { roster, Monster } from "./monster";
import { dispose } from "./city";
import { multiplier, rank, storage, RAGE_MAX, RAMPAGE_SECONDS, START_SECONDS, type Round } from "./rules";
import type { CalloutKind } from "./game";
import type { Mission } from "./missions";
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const fmt = (n: number) => n.toLocaleString("en-US");
export class UI {
  lastState = "";
  lastRender = 0;
  best = 0;
  newBest = false;
  beat = Math.max(0, Number(new URLSearchParams(location.search).get("beat")) || 0);
  toastTimer = 0;
  passedBest = false;
  passedBeat = false;
  lifetime = Number(storage("fb-lifetime")) || 0;
  constructor(public game: Game) {
    const overlay = document.createElement("div");
    overlay.id = "overlay";
    overlay.innerHTML = `
    <header><a class="brand" href="./" aria-label="Frontier Block home"><span class="brand-icon">F<span>B</span></span><span>FRONTIER<br>BLOCK<span class="brand-period">®</span></span></a><div class="header-center"><span class="live-dot"></span> SAN FRANCISCO <span class="slash">/</span> UNCONTROLLED EXPERIMENT</div><div class="header-actions"><button id="how" class="quiet">FIELD GUIDE <span>↗</span></button><button id="sound" class="icon" aria-label="Toggle sound"></button><button id="pause" class="icon hidden" aria-label="Pause game">Ⅱ</button></div></header>
    <div class="signal-strip"><span>DEPARTMENT OF ARTIFICIAL MAYHEM</span><span>37.7749° N &nbsp; 122.4194° W</span><span><i></i> CONTAINMENT: OPTIONAL</span></div>
    <main id="landing"><section class="intro"><div class="eyebrow"><span class="edition-tag">SF—01</span> THE LAB HAS LEFT THE CHAT.</div><h1>Small city.<br> Big <em>models.</em></h1><p class="lede">Overfunded. Under-supervised.<br> Five frontier models. One breakable city.</p><div class="stats"><div><b>5</b><span>DISTRICTS</span></div><div><b>1</b><span>ANGRY TOWER</span></div><div><b>0</b><span>GUARDRAILS</span></div></div><button id="start" class="primary">LET’S WRECK IT <span>↗</span></button><p class="micro" id="lifetime">FREE TO PLAY / NO SIGN-UP / SOME REGRETS</p>
    <div class="specimen"><div><span class="specimen-label">ACTIVE ESCAPEE</span><strong id="specimen-name"></strong><span id="specimen-kind"></span><p id="tagline" class="tagline"></p><p id="trait" class="trait"></p></div><img id="specimen-image" alt="Selected monster" /><span class="specimen-stamp">LAB<br>REJECT</span></div></section>
    <aside class="map-caption"><div class="map-heading"><span class="live-dot"></span> LIVE FROM THE FOG <span class="map-seed" id="seed"></span></div><strong>SAN FRANCISCO<span>THE WORLD’S MOST EXPENSIVE SANDBOX.</span></strong><div class="map-foot"><span>SOMA / DESTRUCTION ZONE 01</span><button id="reroll" class="text-button">RESHUFFLE ↻</button></div></aside>
    <div class="scene-note"><span>↖ GOLDEN GATE / THE BAY / THE CITY</span><b>PLEASE DO NOT FEED THE MODELS.</b></div>
    <section class="roster-dock"><div class="picker-heading"><span><b>01—05</b> AI LAB ESCAPEES</span><span>ALL 5 UNLOCKED <span class="roster-arrow">↙</span></span></div><fieldset id="picker"><legend class="sr-only">Choose your monster</legend>${roster.map((m, i) => `<label class="model" style="--model:${m.color};--tint:${m.tint}"><input type="radio" name="model" value="${m.id}" ${m.id === game.monster.model.id ? "checked" : ""}><span class="model-number">0${i + 1} /</span><img class="portrait" data-portrait="${m.id}" alt="" /><span class="model-text"><b>${m.name}</b><span>${m.kind}</span></span><span class="radio-dot"></span><span class="model-status">${m.id === "fable" ? "SUSPICIOUSLY POLITE" : m.id === "astra" ? "KNOWS TOO MUCH" : m.id === "gemini" ? "DOUBLE THE TROUBLE" : m.id === "grok" ? "UNFILTERED FORCE" : "CREATIVE DESTRUCTION"}</span></label>`).join("")}</fieldset></section>
    <footer class="steps"><span>01 / PICK A MODEL</span><span>02 / BREAK THE BLOCK</span><span>03 / SEND THE DAMAGE</span><small>NO REAL STARTUPS WERE HARMED. PROBABLY.</small></footer></main>
    <section id="hud" class="hidden"><div class="score-panel"><span>DAMAGE SCORE</span><strong id="score">0</strong><small id="best"></small><small id="target"></small><ol id="missions" class="missions"></ol></div><div class="timer" id="timer"><div><b id="seconds">45</b><span>SECONDS LEFT</span></div><span id="extend" class="extend"></span></div><div class="block-panel"><span id="wave" class="wave-tag">BLOCK 1</span><b id="buildings">0 / 16</b><span>BUILDINGS DEMOLISHED</span><div class="combo-label"><span id="combo-label">MAKE SOME CHAOS</span><b id="multi">×1</b></div><div class="combo-track"><i id="combo-fill"></i></div></div></section><div id="boss" class="boss hidden"><b>SUTRO TOWER</b><i><u id="boss-fill"></u></i></div><div id="callouts" aria-live="polite"></div><button id="rage" class="rage hidden" aria-label="Rampage"><i id="rage-fill"></i><b id="rage-label">RAGE</b><kbd>F</kbd></button><div id="vignette"></div>
    <div id="controls" class="hidden"><div id="stickzone" aria-label="Movement: drag anywhere on this side"><div id="joystick"><span></span></div></div><div class="key-guide">W A S D <span>MOVE</span> · SPACE <span>SMASH</span> · E <span>GRAB / THROW</span> · R <span>STOMP</span> · F <span>RAMPAGE</span></div><div class="actions"><button id="grab"><span>E</span><b id="grab-label">GRAB</b></button><button id="stomp"><span>R</span><b id="stomp-label">STOMP</b></button><button id="smash"><span>SPACE</span><b>SMASH</b></button></div></div>
    <div id="pause-overlay" class="modal hidden" role="dialog" aria-modal="true" aria-label="Paused"><div class="modal-card"><div class="eyebrow">EVEN MENACES NEED A MINUTE</div><h2>Taking a<br>breather?</h2><ol id="pause-missions" class="missions report-missions"></ol><button id="resume" class="primary">BACK TO THE CHAOS ↗</button><button id="back" class="quiet">Back to the block</button></div></div>
    <div id="results" class="modal hidden" role="dialog" aria-modal="true" aria-label="Damage report"><div class="modal-card report"><div class="eyebrow">SAN FRANCISCO / DAMAGE REPORT</div><div id="rank" class="rank"></div><h2 id="result-title"></h2><p id="result-subtitle"></p><div class="badges" id="badges"></div><div class="result-stats"><div><span>DAMAGE SCORE</span><b id="result-score"></b></div><div><span>BUILDINGS</span><b id="result-buildings"></b></div><div><span>BLOCK REACHED</span><b id="result-wave"></b></div><div><span>BEST COMBO</span><b id="result-combo"></b></div><div><span>DRONES SWATTED</span><b id="result-drones"></b></div><div><span>YOUR BEST</span><b id="result-best"></b></div></div><ol id="result-missions" class="missions report-missions"></ol><button id="again" class="primary">WRECK IT AGAIN ↗</button><div class="share-buttons"><button id="share">Challenge a friend ↗</button><button id="save">Save scorecard ↓</button></div><button id="new-result" class="quiet">New block ↻</button></div></div>
    <div id="help" class="modal hidden" role="dialog" aria-modal="true" aria-label="How to play"><div class="modal-card"><button id="close-help" class="close" aria-label="Close instructions">×</button><div class="eyebrow">HOW TO PLAY</div><h2>A crash course.</h2><p>You start with 45 seconds. Knock things down to earn more.</p><dl><dt>WASD / ARROWS</dt><dd>Move through the city. On a phone, drag anywhere on the left side.</dd><dt>SPACE / HOLD CITY</dt><dd>Smash what’s in front of you. Buildings fall away from you, and the arrow shows where. A gold arrow means it will hit the next one.</dd><dt>E / GRAB</dt><dd>Pick up a nearby car. Press again to throw it.</dd><dt>R / STOMP</dt><dd>Hit everything nearby, drones included. Recharges in seconds.</dd><dt>F / RAGE BAR</dt><dd>When rage is full, go on a RAMPAGE: bigger, faster, double score, and every smash fires your monster’s own power.</dd><dt>P / ESC</dt><dd>Pause. Breathe. Reconsider nothing.</dd></dl><p class="micro">Every demolition adds time. Chain them within 3.5 seconds for a combo — hits keep it warm. Clear all 16 and a taller block rises. Soften a row first, then topple the end one for a domino chain. Golden towers pay triple; gas stations explode. Sutro Tower turns up on every second block: step out of its red circle, and drop buildings on it. Knock drone shots back with a smash.</p></div></div><div id="toast" role="status"></div><div id="popups"></div>`;
    document.getElementById("app")!.append(overlay);
    // A three-column game launcher: character rail, city viewport, launch console.
    const landing=$("landing"), intro=document.querySelector(".intro")!;
    const launch=document.createElement("section");launch.className="launch-panel";
    launch.append(document.querySelector(".specimen")!,document.querySelector(".stats")!,$("start"),intro.querySelector(".micro")!);
    const arena=document.createElement("section");arena.id="arena";arena.setAttribute("aria-label","San Francisco city preview");
    arena.append(game.container,document.querySelector(".map-caption")!,document.querySelector(".scene-note")!);
    landing.append(document.querySelector(".roster-dock")!,arena,launch);
    game.onUpdate = () => this.update();
    game.onEnd = () => this.end();
    game.onToast = (s) => this.toast(s);
    game.onPopup = (n, p, tier) => this.popup(n, p, tier);
    game.onCallout = (text, kind, sub) => this.callout(text, kind, sub);
    game.onBoss = (health, max) => {
      $("boss").classList.toggle("hidden", !max);
      $("boss-fill").style.width = (max ? (health / max) * 100 : 0) + "%";
    };
    game.onExtend = (s) => this.extend(s);
    game.onMission = (m) => {
      this.callout("CONTRACT COMPLETE", "gold", `${m.text} · +750`);
      this.renderMissions();
    };
    $("start").onclick = $("again").onclick = () => {
      game.start();
      this.passedBest = this.passedBeat = false;
      this.renderMissions();
    };
    $("rage").onclick = () => game.rampage();
    $("resume").onclick = $("pause").onclick = () => game.pause();
    $("back").onclick = () => game.reset();
    $("reroll").onclick = $("new-result").onclick = () => {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      game.reset(a[0]);
      const url = new URL(location.href);
      url.searchParams.set("block", String(a[0]));
      history.replaceState(null, "", url);
    };
    $("how").onclick = () => {
      if (game.round.state === "playing") game.pause();
      $("help").classList.remove("hidden");
      $("close-help").focus();
    };
    $("close-help").onclick = () => {
      $("help").classList.add("hidden");
      $("how").focus();
    };
    $("sound").onclick = () => {
      game.sound.toggle();
      this.updateSound();
    };
    this.updateSound();
    $("picker").addEventListener("change", (e) => {
      const id = (e.target as HTMLInputElement).value;
      game.choose(roster.find((m) => m.id === id)!);
      storage("fb-model", id);
      this.updateChoice();
    });
    this.updateChoice();
    $("smash").onpointerdown = (e) => {
      game.attackHeld = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) $("smash").addEventListener(ev, () => (game.attackHeld = false));
    // The stick appears under whichever thumb lands on the left side of the screen.
    const zone = $("stickzone"),
      joy = $("joystick"),
      knob = joy.firstElementChild as HTMLElement,
      reach = 38;
    let pointer: number | null = null,
      home = { x: 0, y: 0 };
    zone.onpointerdown = (e) => {
      if (pointer !== null) return;
      e.preventDefault();
      pointer = e.pointerId;
      zone.setPointerCapture(pointer);
      const r = zone.getBoundingClientRect(),
        half = joy.offsetWidth / 2;
      home = { x: Math.min(Math.max(e.clientX, r.left + half), r.right - half), y: Math.min(Math.max(e.clientY, r.top + half), r.bottom - half) };
      joy.style.left = home.x - r.left - half + "px";
      joy.style.top = home.y - r.top - half + "px";
      joy.style.bottom = "auto";
      joy.classList.add("held");
    };
    zone.onpointermove = (e) => {
      if (pointer !== e.pointerId) return;
      game.stick.set((e.clientX - home.x) / reach, (e.clientY - home.y) / reach).clampLength(0, 1);
      knob.style.transform = `translate(${game.stick.x * 32}px,${game.stick.y * 32}px)`;
    };
    const release = (e: PointerEvent) => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      game.stick.set(0, 0);
      knob.style.transform = "";
      joy.removeAttribute("style");
      joy.classList.remove("held");
    };
    zone.onpointerup = zone.onpointercancel = release;
    // Buttons act on touch-down: waiting for the finger to lift feels late.
    for (const [id, act] of [["grab", () => game.grab()], ["stomp", () => game.stomp()]] as const) {
      $(id).onpointerdown = (e) => {
        e.preventDefault();
        act();
      };
      $(id).onclick = (e) => e.detail === 0 && act(); // keyboard activation
    }
    $("share").onclick = () => void this.share();
    $("save").onclick = () => this.scorecard();
    document.addEventListener("keydown", (e) => {
      const modal = [...document.querySelectorAll<HTMLElement>(".modal:not(.hidden)")].at(-1);
      if (e.code === "Escape" && !$("help").classList.contains("hidden")) $("help").classList.add("hidden");
      if (e.key === "Tab" && modal) {
        const items = [...modal.querySelectorAll<HTMLElement>("button")],
          first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
    this.update();
    setTimeout(() => this.renderPortraits(), 60);
  }
  renderPortraits() {
    // One temporary renderer makes all five local portrait images, then releases its context.
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(240, 260);
    renderer.setPixelRatio(1);
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = 0.95;
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight("#fff8ef", "#9cabb9", 2.4));
    const key = new T.DirectionalLight("#fff3df", 3.5);
    key.position.set(-4, 7, 6);
    scene.add(key);
    const fill = new T.DirectionalLight("#c5e9ff", 2);
    fill.position.set(4, 3, -2);
    scene.add(fill);
    const camera = new T.PerspectiveCamera(32, 240 / 260, 0.1, 50);
    camera.position.set(7, 5.3, 11);
    camera.lookAt(0, 2.85, 0);
    for (const model of roster) {
      const monster = new Monster(model, false);
      scene.add(monster.root);
      monster.root.rotation.y = 0.15;
      renderer.render(scene, camera);
      const target = document.querySelector<HTMLImageElement>(`[data-portrait="${model.id}"]`);
      if (target) target.src = renderer.domElement.toDataURL();
      scene.remove(monster.root);
      dispose(monster.root);
    }
    renderer.dispose();
    renderer.forceContextLoss();
    this.updateChoice();
  }
  updateSound() {
    $("sound").textContent = this.game.sound.muted ? "♪̸" : "♪";
    $("sound").setAttribute("aria-pressed", String(!this.game.sound.muted));
  }
  updateChoice() {
    $("start").innerHTML = `PLAY AS ${this.game.monster.model.name.toUpperCase()} <span>↗</span>`;
    $("specimen-name").textContent = this.game.monster.model.name;
    $("specimen-kind").textContent = this.game.monster.model.kind;
    document.documentElement.style.setProperty("--selected", this.game.monster.model.color);
    const portrait = document.querySelector<HTMLImageElement>(`[data-portrait="${this.game.monster.model.id}"]`);
    if (portrait?.src) $<HTMLImageElement>("specimen-image").src = portrait.src;
    $("tagline").textContent = `“${this.game.monster.model.tagline}”`;
    $("trait").textContent = this.game.monster.model.trait;
    $("lifetime").textContent = this.lifetime ? `LIFETIME: ${fmt(this.lifetime)} BUILDINGS FLATTENED` : "FREE TO PLAY / NO SIGN-UP / SOME REGRETS";
    this.best = Number(storage("fb-best-" + this.game.monster.model.id)) || 0;
  }
  update() {
    const g = this.game,
      r = g.round;
    if (this.lastState !== r.state) {
      this.lastState = r.state;
      document.body.dataset.state = r.state;
      if (r.state === "ready") $("arena").prepend(g.container);
      else $("app").prepend(g.container);
      $("landing").classList.toggle("hidden", r.state !== "ready");
      $("hud").classList.toggle("hidden", r.state === "ready");
      $("controls").classList.toggle("hidden", r.state !== "playing");
      $("rage").classList.toggle("hidden", r.state !== "playing");
      $("pause").classList.toggle("hidden", r.state !== "playing");
      $("pause-overlay").classList.toggle("hidden", r.state !== "paused");
      $("results").classList.toggle("hidden", r.state !== "ended");
      if (r.state !== "playing") $("callouts").replaceChildren();
      if (r.state === "paused") $("resume").focus();
      if (r.state === "ended") $("again").focus();
      requestAnimationFrame(() => g.resize());
    }
    if (r.state === "playing") this.milestones(r);
    if (performance.now() - this.lastRender < 60) return;
    this.lastRender = performance.now();
    $("seed").textContent = "#" + g.seed;
    $("score").textContent = fmt(r.score);
    $("seconds").textContent = String(Math.ceil(r.seconds));
    $("timer").style.setProperty("--progress", `${Math.min(1, r.seconds / START_SECONDS) * 360}deg`);
    $("timer").classList.toggle("urgent", r.seconds <= 10);
    document.body.classList.toggle("low-time", r.state === "playing" && r.seconds <= 10);
    document.body.classList.toggle("rampaging", r.rampage > 0);
    document.body.classList.toggle("hurt", g.hurtTime > 0.3);
    $("wave").textContent = `${r.wave} · ${g.block.district.name}`;
    $("combo-label").parentElement!.parentElement!.classList.toggle("idle", !r.combo);
    $("buildings").textContent = `${r.waveDestroyed} / 16`;
    $("best").textContent = `PERSONAL BEST  ${fmt(this.best)}`;
    $("target").textContent = this.beat ? `FRIEND’S TARGET  ${fmt(this.beat)}` : "";
    $("multi").textContent = "×" + multiplier(r);
    $("multi").dataset.tier = String(Math.min(5, multiplier(r)));
    $("combo-label").textContent = r.combo ? `${r.combo} DEMOLITION COMBO` : "MAKE SOME CHAOS";
    $("combo-fill").style.width = (r.comboTime / 3.5) * 100 + "%";
    $("stomp").style.setProperty("--cooldown", `${(1 - g.stompCd / g.stats.stomp) * 360}deg`);
    $("stomp-label").textContent = g.stompCd > 0 ? `${Math.ceil(g.stompCd)}s` : "STOMP";
    $("stomp").setAttribute("aria-disabled", String(g.stompCd > 0));
    $("grab-label").textContent = g.held ? "THROW" : "GRAB";
    const ready = r.rage >= RAGE_MAX && r.rampage <= 0;
    $("rage-fill").style.width = (r.rampage > 0 ? (r.rampage / RAMPAGE_SECONDS) * 100 : (r.rage / RAGE_MAX) * 100) + "%";
    $("rage").classList.toggle("ready", ready);
    $("rage").classList.toggle("active", r.rampage > 0);
    $("rage-label").textContent = r.rampage > 0 ? `RAMPAGE ${Math.ceil(r.rampage)}s` : ready ? "RAMPAGE READY" : "RAGE";
    this.renderMissions(true);
  }
  /** Personal-best and friend-target crossings are called out the moment they happen. */
  milestones(r: Round) {
    if (!this.passedBest && this.best > 0 && r.score > this.best) {
      this.passedBest = true;
      this.callout("NEW PERSONAL BEST", "gold", "Keep going.");
    }
    if (!this.passedBeat && this.beat > 0 && r.score > this.beat) {
      this.passedBeat = true;
      this.callout("FRIEND’S SCORE BEATEN", "gold", "Rub it in later.");
    }
  }
  renderMissions(progressOnly = false) {
    const g = this.game,
      html = g.missions
        .map((m: Mission) => {
          const done = g.missionDone.has(m.id),
            v = Math.min(m.goal, m.stat(g.round));
          return `<li class="${done ? "done" : ""}"><i>${done ? "✓" : ""}</i><span>${m.text}</span><b>${done ? "+750" : m.goal > 1 ? `${fmt(Math.floor(v))}/${fmt(m.goal)}` : ""}</b></li>`;
        })
        .join("");
    for (const id of progressOnly ? ["missions", "pause-missions"] : ["missions", "pause-missions", "result-missions"]) if ($(id).innerHTML !== html) $(id).innerHTML = html;
  }
  callout(text: string, kind: CalloutKind, sub?: string) {
    const box = $("callouts"),
      el = document.createElement("div");
    el.className = `callout ${kind}`;
    el.innerHTML = `<b></b>${sub ? "<span></span>" : ""}`;
    el.querySelector("b")!.textContent = text;
    if (sub) el.querySelector("span")!.textContent = sub;
    // A newer headline replaces older ones of the same kind rather than stacking up.
    box.querySelectorAll(`.callout.${kind}`).forEach((c) => c.remove());
    while (box.children.length > 2) box.firstElementChild?.remove();
    box.append(el);
    setTimeout(() => el.remove(), kind === "wave" || kind === "rampage" ? 1900 : 1500);
  }
  extend(seconds: number) {
    const el = $("extend");
    el.textContent = (seconds > 0 ? "+" : "−") + Math.abs(seconds).toFixed(seconds % 1 ? 1 : 0) + "s";
    el.classList.toggle("minus", seconds < 0);
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    if (seconds > 0) this.game.sound.play("extend");
  }
  end() {
    const g = this.game,
      r = g.round;
    this.newBest = r.score > this.best;
    if (this.newBest) {
      this.best = r.score;
      storage("fb-best-" + g.monster.model.id, String(this.best));
    }
    const name = g.monster.model.name;
    $("rank").textContent = rank(r.destroyed);
    $("result-title").textContent = r.wave > 2 ? "There goes the city." : r.wave > 1 ? "There goes the neighborhood." : "Well, that happened.";
    $("result-subtitle").textContent = `${name} would like to apologize. ${name} will not.`;
    $("result-score").textContent = fmt(r.score);
    $("result-buildings").textContent = fmt(r.destroyed);
    $("result-wave").textContent = String(r.wave);
    $("result-drones").textContent = String(r.drones);
    this.renderMissions();
    this.lifetime += r.destroyed;
    storage("fb-lifetime", String(this.lifetime));
    $("result-combo").textContent = String(r.bestCombo);
    $("result-best").textContent = fmt(this.best);
    $("badges").innerHTML =
      (this.newBest ? "<span>PERSONAL BEST!</span>" : "") + (this.beat && r.score > this.beat ? "<span>FRIEND’S SCORE BEATEN!</span>" : "") +
      (g.missionDone.size === g.missions.length ? "<span>ALL CONTRACTS COMPLETE</span>" : "");
    this.updateChoice();
    this.update();
  }
  toast(message: string) {
    $("toast").textContent = message;
    $("toast").classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => $("toast").classList.remove("show"), 2800);
  }
  popup(n: number, p: T.Vector3, tier: number) {
    const v = p.clone().project(this.game.camera),
      rect = this.game.renderer.domElement.getBoundingClientRect(),
      el = document.createElement("span");
    el.className = `popup tier-${Math.min(5, tier)}` + (tier > 5 ? " rampage" : "");
    el.textContent = "+" + fmt(n);
    el.style.left = rect.left + ((v.x + 1) * rect.width) / 2 + "px";
    el.style.top = rect.top + ((1 - v.y) * rect.height) / 2 + "px";
    el.style.setProperty("--size", `${22 + Math.min(tier, 10) * 3}px`);
    $("popups").append(el);
    setTimeout(() => el.remove(), 1100);
  }
  async share() {
    const url = new URL(location.href);
    url.search = "";
    url.searchParams.set("block", String(this.game.seed));
    url.searchParams.set("beat", String(this.game.round.score));
    try {
      if (navigator.share)
        await navigator.share({
          title: "FRONTIER BLOCK",
          text: `I did ${fmt(this.game.round.score)} points of damage. Your turn.`,
          url: url.href,
        });
      else {
        await navigator.clipboard.writeText(url.href);
        this.toast("Challenge link copied. Send the damage.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        try {
          await navigator.clipboard.writeText(url.href);
          this.toast("Challenge link copied.");
        } catch {
          this.toast("Copy the challenge URL from your address bar.");
          history.replaceState(null, "", url);
        }
      }
    }
  }
  scorecard() {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 630;
    const x = c.getContext("2d")!,
      g = this.game,
      r = g.round;
    x.fillStyle = "#111b20";
    x.fillRect(0, 0, 1200, 630);
    x.fillStyle = g.monster.model.color;
    x.fillRect(840, 0, 360, 630);
    x.fillStyle = "#edf0e5";
    x.font = "bold 28px Ubuntu, sans-serif";
    x.fillText("FRONTIER BLOCK / SAN FRANCISCO", 55, 65);
    x.font = "bold 26px Ubuntu, sans-serif";
    x.fillText(rank(r.destroyed), 55, 135);
    x.font = "bold 116px Ubuntu, sans-serif";
    x.fillText(fmt(r.score), 50, 265);
    x.font = "22px Ubuntu, sans-serif";
    x.fillText("POINTS OF BEAUTIFULLY UNNECESSARY DAMAGE", 55, 309);
    x.font = "bold 30px Ubuntu, sans-serif";
    x.fillText(`${g.monster.model.name.toUpperCase()}  /  ${r.destroyed} BUILDINGS  /  BLOCK ${r.wave}`, 55, 380);
    x.font = "20px Ubuntu, sans-serif";
    x.fillText(`BLOCK #${g.seed}  ·  CAN YOU DO WORSE?`, 55, 425);
    x.fillStyle = "#edf0e5";
    for (let i = 0; i < 24; i++) {
      const h = 35 + ((i * 37) % 83);
      x.fillRect(i * 52, 630 - h, 43, h);
    }
    x.beginPath();
    x.moveTo(915, 630);
    x.lineTo(955, 430);
    x.lineTo(995, 630);
    x.fill();
    x.strokeStyle = "#c0392b";
    x.lineWidth = 7;
    x.beginPath();
    x.moveTo(50, 590);
    x.lineTo(50, 490);
    x.moveTo(310, 590);
    x.lineTo(310, 490);
    x.moveTo(0, 510);
    x.quadraticCurveTo(175, 640, 365, 510);
    x.moveTo(0, 565);
    x.lineTo(365, 565);
    x.stroke();
    const portrait=document.querySelector<HTMLImageElement>(`[data-portrait="${g.monster.model.id}"]`);
    if(portrait?.complete && portrait.naturalWidth) x.drawImage(portrait,850,130,340,369);
    c.toBlob((blob) => {
      if (!blob) {
        this.toast("Could not save this scorecard.");
        return;
      }
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = `frontier-block-${g.seed}-${r.score}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
}
