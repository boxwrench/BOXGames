import { Track, type Deck } from "../track/track";
import { T } from "../tuning";
import { slingArc } from "./sling";
/**
 * The Land Trout surfaces under the trail: its snout rises out of a flat between two sections at least `ahead` metres
 * away, its back clears everything below, and it ends at the tail, which flicks PJ onto a designed landing.
 */
export function troutBack(track: Track, from: number, ahead: number): Deck | undefined {
  for (let i = 0; i < track.sections.length - 1; i++) {
    const { x1 } = track.sections[i];
    if (x1 < from + ahead) continue;
    if (x1 + T.troutLength + T.slingReach > track.end) return undefined;
    // Rollers start climbing at once and would poke through the snout; jumps begin with a flat.
    if (track.sections[i + 1].kind === "rollers") continue;
    const back = backFrom(track, x1);
    if (slingArc(track, back.x1, back.line.heightAt(back.x1 - 1e-6), T.airGravity)) return back;
  }
  return undefined;
}
function backFrom(track: Track, x0: number): Deck {
  const x1 = x0 + T.troutLength,
    step = T.troutLength / 9,
    /** Highest trail near x, so pits and lips underneath never show in the back's shape. */
    under = (x: number) => {
      let top = -Infinity;
      for (let d = -14; d <= 14; d += 1) top = Math.max(top, track.heightAt(Math.max(x0, x + d)));
      return top;
    },
    // Up over the head and shoulders, a long rolling back worth pumping, then a kick up at the tail.
    rise = [0, 2.6, 4.6, 5.6, 4.7, 5.6, 4.6, 5.2, 4, 5],
    ys = rise.map((h, i) => (i ? under(x0 + i * step) + h : track.heightAt(x0)));
  // No step steeper than PJ can ride.
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] - 0.4 * step);
  for (let i = ys.length - 2; i > 0; i--) ys[i] = Math.max(ys[i], ys[i + 1] - 0.4 * step);
  const line = new Track();
  ys.forEach((y, i) => line.add({ x: x0 + i * step, y, m: i === 0 ? 0 : i === ys.length - 1 ? 0.3 : (ys[i + 1] - ys[i - 1]) / (2 * step) }));
  return { kind: "trout", x0, x1, line };
}
