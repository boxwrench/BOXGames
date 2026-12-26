import type { Grade, SimEvent, Trick } from "../sim/rider";
import { T } from "../tuning";
import { Line, type Banked } from "./line";
/** By grab id: each button alone, then with back, then with forward. */
export const GRAB_NAMES = ["Superman", "Tailwhip", "No-Hander", "Can-Can", "Barspin", "Toboggan", "Belly Flop", "Propeller", "Fish Slap"] as const;
const FLIP_WORDS = ["", "", "Double ", "Triple ", "Quad "];
export const flipName = (dir: "back" | "front", n: number) => `${FLIP_WORDS[Math.min(n, 4)]}${dir === "back" ? "Backflip" : "Frontflip"}`;
/** Spec §5.7: single 500, double 1,200, triple 2,000, then +1,000 per extra rotation. */
export const flipPoints = (n: number) => (n <= 0 ? 0 : n === 1 ? 500 : n === 2 ? 1200 : 2000 + (n - 3) * 1000);
const LAND_BONUS: Record<Grade, number> = { perfect: 1.5, buttery: 1.2, clean: 1, sketchy: 1 };
const FLOW_CHANGE: Record<Grade, number> = { perfect: 2, buttery: 1, clean: 0, sketchy: -1 };
type Grab = Extract<Trick, { kind: "grab" }>;
/** Fishing names for special mixes, most impressive first; undefined = list the tricks. */
export function comboName(tricks: Trick[], apexTime: number): string | undefined {
  const flip = tricks.find((t) => t.kind === "flip"),
    grabs = tricks.filter((t): t is Grab => t.kind === "grab"),
    is = (id: number) => grabs.some((t) => t.grab === id),
    has = (family: number) => grabs.some((t) => t.grab % 3 === family),
    late = grabs.find((t) => t.grab % 3 === 2 && Math.abs(t.releasedAt - apexTime) <= T.catchWindow);
  if (is(6) && is(7) && is(8)) return "Department of Fish & Weird";
  if (has(0) && has(1) && has(2)) return "Full Tackle Box";
  if (flip && flip.n >= 3) return "Lunker Loop";
  if (flip && flip.n === 2 && is(8)) return "Double-Battered Fish";
  if (flip && flip.dir === "back" && flip.n === 2) return "The Double Hookset";
  if (flip && is(8)) return "Flipped Fillet";
  if (flip && is(7)) return "Outboard Motor";
  if (flip && is(6)) return "Catfish Cannonball";
  if (flip && is(5)) return "Ice Fishing Trip";
  if (flip && is(4)) return "The Spinnerbait";
  if (flip && is(3)) return "Crappie Can-Can";
  if (flip && has(1)) return "Largemouth Tailwhip";
  if (flip && flip.dir === "back" && has(0)) return "Bluegill Backflip";
  if (is(6) && is(8)) return "Slippery When Wet";
  if (is(7) && is(4)) return "Tangled Reel";
  if (is(3) && is(5)) return "Bait Shop Ballet";
  if (late) return "Catch-and-Release";
  return undefined;
}
export const trickNames = (tricks: Trick[]) => tricks.map((t) => (t.kind === "flip" ? flipName(t.dir, t.n) : GRAB_NAMES[t.grab]));
export interface AirScore {
  name: string;
  tricks: string[];
  base: number;
  multiplier: number;
  /** What this air is worth at today's multipliers; not safe until the line banks. */
  points: number;
  grade: Grade;
  flow: number;
  flowChange: number;
  airTime: number;
  perfectPop: boolean;
}
/** Run score (spec §5.6–5.7): distance plus banked air points, and the Flow meter. */
export class Score {
  distance = 0;
  airPoints = 0;
  flow = 0;
  /** Depth × omen multiplier applied to air points (set by the game from the director). */
  bonus = 1;
  best?: AirScore;
  bestAirTime = 0;
  /** The line being built, and who to tell when it banks. */
  readonly line = new Line();
  onBank = (_: Banked) => {};
  private grounded = 0;
  private perfectPop = false;
  get total() {
    return Math.floor(this.distance) + this.airPoints;
  }
  /** Everything multiplying the line right now. */
  get scale() {
    return Math.max(1, this.line.multiplier) * (1 + T.flowScore * this.flow) * this.bonus;
  }
  /** Ends the line and pays it out. */
  bank() {
    if (!this.line.active) return;
    const paid: Banked = { points: Math.round(this.line.points * this.scale), multiplier: this.line.multiplier, tricks: this.line.labels.length };
    this.line.clear();
    this.airPoints += paid.points;
    this.onBank(paid);
  }
  handle(e: SimEvent): AirScore | undefined {
    if (e.type === "pump") this.line.pump();
    if (e.type === "wheelie") {
      if (e.looped) this.bank();
      else {
        this.line.add(`wheelie-${e.dir}`, e.dir === "back" ? "Wheelie" : "Nose Wheelie", Math.round(e.seconds * 10) * T.wheeliePointsPerTenth);
        this.grounded = 0;
      }
    }
    if (e.type === "pop") this.perfectPop = e.perfect;
    if (e.type !== "land") return undefined;
    let base = this.perfectPop ? T.perfectPopPoints : 0,
      fresh = base;
    const names = trickNames(e.tricks);
    e.tricks.forEach((t, i) => {
      const worth = t.kind === "flip" ? flipPoints(t.n) : Math.round(t.seconds * 10) * T.grabPointsPerTenth;
      base += worth;
      fresh += this.line.add(t.kind === "flip" ? `${t.dir}${t.n}` : `grab${t.grab}`, names[i], worth);
    });
    // The landing scales what this air added; a sketchy one halves the whole line.
    if (this.line.active) this.line.points += fresh * LAND_BONUS[e.grade] - (fresh - (this.perfectPop ? T.perfectPopPoints : 0));
    else fresh = 0;
    if (e.grade === "sketchy") this.line.halve();
    const multiplier = Math.max(1, this.line.multiplier),
      points = Math.round(fresh * LAND_BONUS[e.grade] * (e.grade === "sketchy" ? 0.5 : 1) * this.scale),
      before = this.flow;
    this.flow = Math.min(T.flowMax, Math.max(0, this.flow + FLOW_CHANGE[e.grade]));
    if (e.tricks.length) this.grounded = 0;
    this.bestAirTime = Math.max(this.bestAirTime, e.airTime);
    const result: AirScore = {
        name: comboName(e.tricks, e.apexTime) ?? names.join(" + "),
        tricks: names,
        base,
        multiplier,
        points,
        grade: e.grade,
        flow: this.flow,
        flowChange: this.flow - before,
        airTime: e.airTime,
        perfectPop: this.perfectPop,
      };
    this.perfectPop = false;
    if (points && (!this.best || points > this.best.points)) this.best = result;
    return result;
  }
  /** Pays for a cast; false (and free) if PJ hasn't the Flow. */
  spendFlow(levels: number) {
    if (this.flow < levels) return false;
    this.flow -= levels;
    this.grounded = 0;
    return true;
  }
  /** A cast joins the line like any other trick. */
  cast() {
    this.line.add("cast", "Cast", T.castPoints);
  }
  /** A snag: the line and all Flow are gone. */
  snag() {
    this.line.clear();
    this.flow = 0;
    this.grounded = 0;
  }
  /** Points from outside the trick system: depth milestones, omen bonuses, fish caught. */
  award(points: number) {
    this.airPoints += Math.round(points);
  }
  /** Tracks distance, the line's clock and Flow decay; returns true when Flow just dropped a level. */
  tick(dt: number, grounded: boolean, distance: number, wheelie = 0) {
    this.distance = distance;
    // A wheelie holds the line, but one that has gone stale only slows the clock.
    const rate = !grounded ? 0 : wheelie ? 1 - this.line.freshness(wheelie > 0 ? "wheelie-back" : "wheelie-front") : 1;
    if (this.line.tick(dt, rate)) this.bank();
    if (!grounded) return false;
    this.grounded += dt;
    if (this.grounded < T.flowDecay) return false;
    this.grounded = 0;
    if (!this.flow) return false;
    this.flow--;
    return true;
  }
}
