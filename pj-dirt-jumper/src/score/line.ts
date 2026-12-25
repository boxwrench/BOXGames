import { T } from "../tuning";
/** What a line paid when it ended. */
export interface Banked {
  points: number;
  multiplier: number;
  tricks: number;
}
/**
 * One trick line: tricks chained across jumps. New tricks raise the multiplier. Repeats go stale: they pay less and buy
 * less time, so a line pays out by itself once PJ runs out of new things to do.
 */
export class Line {
  points = 0;
  multiplier = 0;
  /** Trick labels in order, for the HUD. */
  readonly labels: string[] = [];
  /** Seconds of plain riding left before it banks. */
  left = 0;
  private seen = new Map<string, number>();
  get active() {
    return this.labels.length > 0;
  }
  /** Adds a trick and returns the points it brought after going stale. */
  add(id: string, label: string, base: number) {
    const fresh = this.freshness(id),
      points = base * fresh;
    if (fresh === 1) this.multiplier++;
    this.points += points;
    this.labels.push(label);
    this.renew(id);
    return points;
  }
  /** 1 for something not done in this line yet, down to the last entry of T.stale. */
  freshness(id: string) {
    return T.stale[Math.min(this.seen.get(id) ?? 0, T.stale.length - 1)];
  }
  private renew(id: string) {
    this.left = Math.max(this.left, T.lineCarry * this.freshness(id));
    this.seen.set(id, (this.seen.get(id) ?? 0) + 1);
  }
  /** A well-timed pump buys time, less with each one. */
  pump() {
    if (this.active) this.renew("pump");
  }
  /** Runs the clock at `rate` (0 while airborne or on a fresh wheelie); true when the line should bank. */
  tick(dt: number, rate: number) {
    if (!this.active) return false;
    this.left -= dt * rate;
    return this.left <= 0;
  }
  halve() {
    this.points /= 2;
  }
  clear() {
    this.points = this.multiplier = this.left = 0;
    this.labels.length = 0;
    this.seen.clear();
  }
}
