import { storage } from "./rules";
export type SoundKind =
  | "swing"
  | "hit"
  | "crash"
  | "boom"
  | "pickup"
  | "throw"
  | "stomp"
  | "tick"
  | "combo"
  | "zap"
  | "fire"
  | "pop"
  | "rampage"
  | "wave"
  | "rise"
  | "mission"
  | "step"
  | "extend"
  | "end"
  | "creak"
  | "beam"
  | "roar";
interface Voice {
  type?: OscillatorType;
  f0: number;
  f1?: number;
  dur: number;
  vol: number;
  at?: number;
  attack?: number;
  filter?: { type: BiquadFilterType; f0: number; f1?: number; q?: number };
}
const PENTA = [0, 3, 5, 7, 10];
// Everything is synthesized: oscillators for tone, one shared noise buffer for crunch and air.
export class Sound {
  muted = storage("fb-muted") === "true";
  ctx?: AudioContext;
  master?: GainNode;
  bus?: GainNode;
  noise?: AudioBuffer;
  intensity = 0;
  wantMusic = false;
  private looping = false;
  private step = 0;
  private next = 0;
  private timer = 0;
  unlock() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext()),
        comp = c.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 5;
      this.master = c.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(comp).connect(c.destination);
      this.bus = c.createGain();
      this.bus.gain.value = 0.3;
      this.bus.connect(this.master);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
  }
  toggle() {
    this.muted = !this.muted;
    storage("fb-muted", String(this.muted));
    if (!this.muted) this.unlock();
    this.music(this.wantMusic);
  }
  private voice(v: Voice, dest = this.master!, noise = false) {
    const c = this.ctx!,
      t = v.at ?? c.currentTime,
      g = c.createGain();
    let src: AudioScheduledSourceNode;
    if (noise) {
      const n = c.createBufferSource();
      n.buffer = this.noise!;
      n.loop = true;
      n.playbackRate.value = v.f0;
      src = n;
    } else {
      const o = c.createOscillator();
      o.type = v.type ?? "sine";
      o.frequency.setValueAtTime(v.f0, t);
      if (v.f1) o.frequency.exponentialRampToValueAtTime(v.f1, t + v.dur);
      src = o;
    }
    let out: AudioNode = src;
    if (v.filter) {
      const f = c.createBiquadFilter();
      f.type = v.filter.type;
      f.Q.value = v.filter.q ?? 0.8;
      f.frequency.setValueAtTime(v.filter.f0, t);
      if (v.filter.f1) f.frequency.exponentialRampToValueAtTime(v.filter.f1, t + v.dur);
      out.connect(f);
      out = f;
    }
    const a = v.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v.vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + v.dur);
    out.connect(g).connect(dest);
    src.start(t);
    src.stop(t + a + v.dur + 0.05);
  }
  private hiss(v: Omit<Voice, "f0"> & { rate?: number }, dest?: GainNode) {
    this.voice({ ...v, f0: v.rate ?? 1 }, dest, true);
  }
  play(kind: SoundKind, amount = 1) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    switch (kind) {
      case "swing":
        this.hiss({ dur: 0.16, vol: 0.18, filter: { type: "bandpass", f0: 500, f1: 2200, q: 1.4 } });
        break;
      case "hit":
        this.voice({ type: "triangle", f0: 150 * amount, f1: 45, dur: 0.14, vol: 0.45 });
        this.hiss({ dur: 0.09, vol: 0.3, filter: { type: "lowpass", f0: 2400, f1: 500 } });
        break;
      case "crash":
        this.hiss({ dur: 0.9, vol: 0.55, filter: { type: "lowpass", f0: 3000, f1: 220 } });
        this.voice({ f0: 90, f1: 26, dur: 0.6, vol: 0.7 });
        for (let i = 0; i < 4; i++)
          this.hiss({ at: t + 0.08 + i * 0.07 + Math.random() * 0.05, dur: 0.07, vol: 0.2, rate: 0.6, filter: { type: "bandpass", f0: 900 + Math.random() * 1400, q: 3 } });
        break;
      case "boom":
        this.hiss({ dur: 1.3, vol: 0.8, filter: { type: "lowpass", f0: 1400, f1: 90 } });
        this.voice({ f0: 70, f1: 18, dur: 1, vol: 0.9 });
        break;
      case "stomp":
        this.voice({ f0: 75, f1: 16, dur: 0.8, vol: 0.95 });
        this.hiss({ dur: 0.6, vol: 0.5, filter: { type: "lowpass", f0: 700, f1: 60 } });
        break;
      case "pickup":
        this.voice({ f0: 240, f1: 640, dur: 0.16, vol: 0.25 });
        break;
      case "throw":
        this.hiss({ dur: 0.32, vol: 0.3, filter: { type: "bandpass", f0: 2200, f1: 300, q: 1.2 } });
        break;
      case "tick":
        this.voice({ type: "square", f0: 920, dur: 0.05, vol: 0.12 });
        break;
      case "combo": {
        // Each demolition in a chain climbs the pentatonic scale.
        const n = Math.max(0, Math.round(amount) - 1),
          f = 330 * Math.pow(2, (PENTA[n % 5] + 12 * Math.min(2, Math.floor(n / 5))) / 12);
        this.voice({ type: "triangle", f0: f, dur: 0.22, vol: 0.22 });
        this.voice({ f0: f * 2, dur: 0.16, vol: 0.08, at: t + 0.03 });
        break;
      }
      case "zap":
        this.voice({ type: "sawtooth", f0: 900, f1: 90, dur: 0.4, vol: 0.28, filter: { type: "lowpass", f0: 3000, f1: 400 } });
        this.hiss({ dur: 0.25, vol: 0.25, filter: { type: "highpass", f0: 2500 } });
        break;
      case "fire":
        this.voice({ type: "square", f0: 1300, f1: 260, dur: 0.22, vol: 0.07 });
        break;
      case "pop":
        this.voice({ type: "square", f0: 480, f1: 1600, dur: 0.12, vol: 0.12 });
        this.hiss({ dur: 0.35, vol: 0.4, filter: { type: "lowpass", f0: 2600, f1: 200 } });
        break;
      case "rampage":
        for (const [i, f] of [110, 138.6, 164.8, 220].entries())
          this.voice({ type: "sawtooth", f0: f, f1: f * 2, dur: 0.9, vol: 0.14, at: t + i * 0.02, filter: { type: "lowpass", f0: 400, f1: 4000 } });
        this.hiss({ dur: 0.9, vol: 0.3, attack: 0.5, filter: { type: "bandpass", f0: 300, f1: 3000 } });
        break;
      case "wave":
        [523, 659, 784, 1046].forEach((f, i) => this.voice({ type: "triangle", f0: f, dur: 0.3, vol: 0.2, at: t + i * 0.09 }));
        break;
      case "rise":
        this.voice({ f0: 40, f1: 110, dur: 1.2, vol: 0.5, attack: 0.3 });
        this.hiss({ dur: 1.2, vol: 0.25, attack: 0.4, filter: { type: "lowpass", f0: 300, f1: 1400 } });
        break;
      case "mission":
        this.voice({ type: "triangle", f0: 880, dur: 0.14, vol: 0.2 });
        this.voice({ type: "triangle", f0: 1318, dur: 0.3, vol: 0.2, at: t + 0.1 });
        break;
      case "extend":
        this.voice({ f0: 1568, dur: 0.1, vol: 0.06 });
        break;
      case "step":
        this.voice({ f0: 62 * amount, f1: 30, dur: 0.12, vol: 0.22 });
        break;
      case "creak":
        this.voice({ type: "sawtooth", f0: 95, f1: 38, dur: 0.55, vol: 0.2, attack: 0.08, filter: { type: "bandpass", f0: 500, f1: 180, q: 5 } });
        this.hiss({ dur: 0.6, vol: 0.2, attack: 0.3, filter: { type: "lowpass", f0: 300, f1: 1500 } });
        break;
      case "beam":
        this.voice({ type: "sawtooth", f0: 1900, f1: 180, dur: 0.28, vol: 0.13, filter: { type: "lowpass", f0: 5000, f1: 600 } });
        this.voice({ f0: 180, f1: 50, dur: 0.3, vol: 0.4 });
        break;
      case "roar":
        // Sutro clears its throat: an old broadcast tower's foghorn.
        for (const f of [58, 61, 87]) this.voice({ type: "sawtooth", f0: f, f1: f * 0.8, dur: 1.5, vol: 0.24, attack: 0.15, filter: { type: "lowpass", f0: 900, f1: 200, q: 3 } });
        break;
      case "end":
        [392, 330, 262].forEach((f, i) => this.voice({ type: "triangle", f0: f, dur: 0.35, vol: 0.2, at: t + i * 0.16 }));
        break;
    }
  }
  /** A 126 BPM loop whose layers stack up with intensity (0 calm → 3 rampage). */
  music(on: boolean) {
    this.wantMusic = on;
    if (on && !this.muted && this.ctx && !this.looping) {
      this.looping = true;
      this.next = this.ctx.currentTime + 0.06;
      this.step = 0;
      this.timer = window.setInterval(() => this.schedule(), 25);
    } else if ((!on || this.muted) && this.looping) {
      this.looping = false;
      clearInterval(this.timer);
    }
  }
  private schedule() {
    const c = this.ctx!,
      sixteenth = 60 / 126 / 4;
    while (this.next < c.currentTime + 0.12) {
      this.beat(this.step, this.next);
      this.next += sixteenth;
      this.step = (this.step + 1) % 64;
    }
  }
  private beat(s: number, at: number) {
    const i = this.intensity,
      b = s % 16,
      bus = this.bus!;
    if (b % 4 === 0 && (i >= 1 || b % 8 === 0)) this.voice({ f0: 130, f1: 42, dur: 0.2, vol: 0.9, at }, bus);
    if (i >= 1 && (b === 4 || b === 12)) this.hiss({ at, dur: 0.14, vol: 0.4, filter: { type: "bandpass", f0: 1800, q: 0.9 } }, bus);
    if (i >= 1 && (i >= 3 ? true : b % 2 === 0)) this.hiss({ at, dur: 0.03, vol: b % 4 === 2 ? 0.2 : 0.1, filter: { type: "highpass", f0: 7000 } }, bus);
    if (b % 2 === 0) {
      const root = [55, 65.41, 49, 73.42][Math.floor(s / 16) % 4],
        f = b % 4 === 2 ? root * 2 : root;
      this.voice({ type: "sawtooth", f0: f, dur: 0.13, vol: 0.28, at, filter: { type: "lowpass", f0: 300 + i * 260, q: 4 } }, bus);
    }
    if (i >= 2 && b % 2 === 1 && (s * 7) % 5 < 3) {
      const root = [220, 261.6, 196, 293.7][Math.floor(s / 16) % 4],
        f = root * Math.pow(2, PENTA[(s * 3) % 5] / 12) * (i >= 3 ? 2 : 1);
      this.voice({ type: "square", f0: f, dur: 0.08, vol: 0.05, at, filter: { type: "lowpass", f0: 2600 } }, bus);
    }
  }
}
