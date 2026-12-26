import { T } from "../tuning";
/** Where an air came from: some tricks only exist in some places. */
export type Place = "trail" | "trout" | "hook" | "rocket";
/** What's going on as the button goes down. */
export interface Moment {
  phase: "up" | "top" | "down";
  /** How long the whole air lasts, s. */
  hang: number;
  /** A flip is under way. */
  flipping: boolean;
  lake: boolean;
  place: Place;
  /** 0 ordinary … 2 fully surreal. */
  level: number;
}
export interface TrickDef {
  id: string;
  name: string;
  /** For making up names: first one's adjective, last one's noun ("Rubbery Picnic"). */
  adj: string;
  noun: string;
  /** 0 a real rider could do it, 1 odd, 2 surreal. */
  weird: 0 | 1 | 2;
  when?: Moment["phase"][];
  /** Least and most air it suits, s. */
  hang?: [number, number];
  /** Only in the middle of a flip. */
  flipping?: true;
  only?: Exclude<Place, "trail"> | "lake";
}
/** Every trick PJ knows. Nobody picks one: the button does whatever suits the moment. */
export const TRICKS: readonly TrickDef[] = [
  { id: "superman", name: "Superman", adj: "Super", noun: "Superman", weird: 0, hang: [1, 99] },
  { id: "tailwhip", name: "Tailwhip", adj: "Whipped", noun: "Whip", weird: 0 },
  { id: "nohander", name: "No-Hander", adj: "Handless", noun: "No-Hander", weird: 0 },
  { id: "cancan", name: "Can-Can", adj: "Kicking", noun: "Can-Can", weird: 0 },
  { id: "barspin", name: "Barspin", adj: "Spinning", noun: "Barspin", weird: 0 },
  { id: "fishslap", name: "Fish Slap", adj: "Slappy", noun: "Fish Slap", weird: 1 },
  { id: "bellyflop", name: "Belly Flop", adj: "Floppy", noun: "Belly Flop", weird: 1, when: ["top", "down"] },
  { id: "propeller", name: "Propeller", adj: "Outboard", noun: "Propeller", weird: 1 },
  { id: "bobblehead", name: "Bobblehead", adj: "Big-Headed", noun: "Bobblehead", weird: 1 },
  { id: "surf", name: "Bike Surfer", adj: "Surfing", noun: "Surfer", weird: 1, when: ["down"] },
  { id: "paper", name: "Morning Paper", adj: "Well-Read", noun: "Newspaper", weird: 1, when: ["top"], hang: [1.2, 99] },
  { id: "nap", name: "Quick Nap", adj: "Sleepy", noun: "Nap", weird: 1, when: ["top", "down"], hang: [1.6, 99] },
  { id: "taffy", name: "Taffy Pull", adj: "Rubbery", noun: "Taffy", weird: 2, when: ["up", "top"] },
  { id: "wings", name: "Bike Wings", adj: "Feathered", noun: "Wings", weird: 2, when: ["up", "top"] },
  { id: "picnic", name: "Picnic", adj: "Catered", noun: "Picnic", weird: 2, when: ["top"], hang: [1.4, 99] },
  { id: "bath", name: "Bath Time", adj: "Soapy", noun: "Bathtub", weird: 2, when: ["top", "down"], hang: [1.4, 99] },
  { id: "umbrella", name: "Bikebrella", adj: "Drifting", noun: "Umbrella", weird: 2, when: ["down"] },
  { id: "limo", name: "Stretch Limo", adj: "Stretched", noun: "Limo", weird: 2 },
  { id: "bikefish", name: "Bikefish", adj: "Fishy", noun: "Bluegill", weird: 2 },
  { id: "disco", name: "Disco Break", adj: "Funky", noun: "Disco", weird: 2 },
  { id: "funsize", name: "Fun Size", adj: "Tiny", noun: "Fun Size", weird: 2 },
  { id: "pinwheel", name: "Three-PJ Pinwheel", adj: "Triple", noun: "Pinwheel", weird: 2, flipping: true },
  { id: "mermaid", name: "Mermaid", adj: "Scaly", noun: "Mermaid", weird: 2, only: "lake" },
  { id: "jellyfish", name: "Jellyfish Drift", adj: "Wobbly", noun: "Jellyfish", weird: 2, only: "lake" },
  { id: "trophy", name: "Trophy Photo", adj: "Prize-Winning", noun: "Trophy", weird: 2, only: "trout" },
  { id: "bait", name: "Live Bait", adj: "Wriggling", noun: "Bait", weird: 2, only: "hook" },
  { id: "figurehead", name: "Hood Ornament", adj: "Chrome", noun: "Hood Ornament", weird: 2, only: "rocket" },
];
export const trickId = (id: string) => TRICKS.findIndex((t) => t.id === id);
const fits = (t: TrickDef, m: Moment) =>
  t.weird <= m.level &&
  (!t.when || t.when.includes(m.phase)) &&
  (!t.hang || (m.hang >= t.hang[0] && m.hang <= t.hang[1])) &&
  (!t.flipping || m.flipping) &&
  (!t.only || (t.only === "lake" ? m.lake : m.place === t.only));
/** The next trick: something that fits and has been done least, the weirder and more particular to the moment the better. `roll` is 0…1. */
export function pickTrick(m: Moment, used: readonly number[], last: number, roll: number) {
  let best = 0,
    bestCost = Infinity;
  TRICKS.forEach((t, i) => {
    if (!fits(t, m)) return;
    // A different shuffle for each roll, so the same jump doesn't always bring the same trick.
    const shuffle = Math.abs(Math.sin((roll * 1000 + 1) * (i + 1) * 12.9898) * 43758.5453) % 1,
      special = t.only || t.flipping ? 2 : t.when ? 0.4 : 0,
      cost = (i === last ? 1000 : 0) + (used[i] ?? 0) * 10 + (m.level - t.weird) * 3 - special + shuffle * 1.5;
    if (cost < bestCost) [best, bestCost] = [i, cost];
  });
  return best;
}
/** One trick done in an air. */
export interface AirTrick {
  id: number;
  /** Seconds it was on show. */
  seconds: number;
  flipped: boolean;
}
/** The part of the rider the button drives. */
export interface Showing {
  /** Trick on show (−1 none), how far into it PJ is (0…1), and for how long. */
  trick: number;
  trickBlend: number;
  trickFor: number;
  /** A tap that came while the last trick was still too new to replace. */
  queued: boolean;
  /** Tricks started this air, in order. */
  airTricks: AirTrick[];
  /** How often each trick has come up this run, so the button keeps finding new ones. */
  used: number[];
  /** Rolls a different shuffle each time. */
  rolls: number;
}
/**
 * The TRICK button: every tap swaps in the next trick, and holding keeps the current one going. Returns true when a
 * new one starts. Tricks finish by themselves shortly after the last tap, so stopping in time is the skill.
 */
export function showTricks(s: Showing, tap: boolean, held: boolean, m: Omit<Moment, "level">, strange: number, dt: number) {
  s.queued ||= tap;
  let started = false;
  if (s.queued && (s.trick < 0 || s.trickFor >= T.trickGap)) {
    s.queued = false;
    const id = pickTrick({ ...m, level: Math.min(2, s.airTricks.length + strange) }, s.used, s.airTricks.at(-1)?.id ?? -1, (++s.rolls * 0.754877) % 1);
    s.used[id] = (s.used[id] ?? 0) + 1;
    s.trick = id;
    s.trickFor = 0;
    s.airTricks.push({ id, seconds: 0, flipped: m.flipping });
    started = true;
  }
  if (s.trick >= 0) {
    s.trickFor += dt;
    s.airTricks[s.airTricks.length - 1].seconds = s.trickFor;
    if (!held && !s.queued && s.trickFor >= T.trickTap) s.trick = -1;
  }
  s.trickBlend = Math.min(1, Math.max(0, s.trickBlend + (s.trick >= 0 ? dt : -dt) / T.trickBlend));
  return started;
}
