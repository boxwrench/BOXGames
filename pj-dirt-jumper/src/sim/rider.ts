import type { Deck, Jump, Track } from "../track/track";
import { T } from "../tuning";
import { sling, slingArc } from "./sling";
import { showTricks, type AirTrick, type Place, type Showing } from "./tricks";
export interface Actions {
  pump: boolean;
  /** −1 = backflip direction (←), +1 = frontflip (→). */
  spin: number;
  /** The TRICK button: a fresh press this step, and whether it's still down. */
  tap: boolean;
  hold: boolean;
}
export const NO_ACTIONS: Actions = { pump: false, spin: 0, tap: false, hold: false };
export type RiderState = "riding" | "air" | "bailed" | "stalled";
export type Grade = "perfect" | "buttery" | "clean" | "sketchy";
export type BailReason = "cased" | "huck" | "sideways";
export type Trick = { kind: "flip"; dir: "back" | "front"; n: number } | { kind: "trick"; id: number; seconds: number; flipped: boolean };
export type SimEvent =
  | { type: "stalled" }
  | { type: "pump"; gain: number }
  | { type: "deck"; deck: Deck }
  /** The Land Trout's tail threw PJ. */
  | { type: "flick" }
  | { type: "wheelie"; dir: "back" | "front"; seconds: number; looped: boolean }
  | { type: "pop"; perfect: boolean }
  | { type: "takeoff"; speed: number }
  /** The button swapped in another trick; `nth` in this air, from 1. */
  | { type: "trick"; id: number; nth: number; flipped: boolean }
  | { type: "flip"; dir: "back" | "front"; total: number }
  | { type: "land"; grade: Grade; tricks: Trick[]; airTime: number; angleError: number; apexTime: number }
  | { type: "bail"; reason: BailReason };
export interface Rider extends Showing {
  /** Position, metres. On the ground y follows the trail. */
  x: number;
  y: number;
  /** Speed along the surface while riding, m/s. */
  v: number;
  /** Horizontal speed the lip took off PJ to fit the ramp, given back on landing. */
  heldBack: number;
  /** Velocity while airborne, m/s. */
  vx: number;
  vy: number;
  /** Bike angle, radians, counter-clockwise (nose up) positive. */
  pitch: number;
  /** Spin rate while airborne, rad/s. */
  omega: number;
  /** Rotation from spin input this air, radians (+ = backflip direction). */
  spun: number;
  /** Completed flips this air, signed like spun. */
  flips: number;
  distance: number;
  pump: boolean;
  preload: number;
  /** Seconds of push left in the legs, and the speed this press has added so far. */
  stroke: number;
  gained: number;
  /** The high line PJ is riding, if any. */
  deck?: Deck;
  stall: number;
  /** Seconds of post-Sketchy wobble left (no pumping). */
  wobble: number;
  /** Pending pop boost for the lip at popLip (NaN when none). */
  pop: number;
  popLip: number;
  /** Lip of the current air, and whether this air has been popped (late pops allowed until latePop). */
  lipX: number;
  popped: boolean;
  /** Thrown by a cast, the hook or the trout: the line holds PJ up, so no diving out of a throw that's already aimed. */
  slung: boolean;
  /** Air gravity here, as a share of the usual (1 = normal; omens can change it). */
  gravity: number;
  /** Wheelie: 0 none, 1 back wheel, −1 nose; how far up the bike is (0…1 = looped out) and for how long. */
  wheelie: number;
  tilt: number;
  wheelieTime: number;
  /** Where this air came from, and how strange the run has become (0…2, set by the game). */
  place: Place;
  strange: number;
  /** Air time of the top of the arc (NaN until reached). */
  apexTime: number;
  airTime: number;
  state: RiderState;
}
/** Everything one air (or wheelie) collects, wiped clean: used at the start, at every takeoff and when a carrier lets go. */
export const freshAir = () => ({
  omega: 0,
  spun: 0,
  flips: 0,
  trick: -1,
  trickBlend: 0,
  trickFor: 0,
  queued: false,
  airTricks: [] as Showing["airTricks"],
  place: "trail" as Place,
  wheelie: 0,
  tilt: 0,
  wheelieTime: 0,
  apexTime: NaN,
  airTime: 0,
  gained: 0,
  deck: undefined,
  stall: 0,
  pop: 0,
  popLip: NaN,
  slung: false,
});
export const createRider = (): Rider => ({
  ...freshAir(),
  used: [],
  rolls: 0,
  strange: 0,
  x: 2,
  y: 0,
  v: T.startSpeed,
  heldBack: 0,
  vx: 0,
  vy: 0,
  gravity: 1,
  pitch: 0,
  distance: 0,
  pump: false,
  preload: 0,
  stroke: T.pumpStroke,
  wobble: 0,
  lipX: NaN,
  popped: false,
  state: "riding",
});
/** How hard the air pulls PJ down here, m/s². */
export const airGravity = (r: Rider) => T.airGravity * r.gravity;
const TAU = Math.PI * 2;
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Adds a rider-made speed change: gains stop at maxSpeed (never cutting speed gravity already gave), losses always apply. */
const boost = (v: number, dv: number, cap: number) => (dv > 0 ? Math.max(v, Math.min(cap, v + dv)) : v + dv);
/** Advances the rider by dt and reports what happened (spec §5). */
export function step(r: Rider, a: Actions, track: Track, dt: number): SimEvent[] {
  if (r.state === "riding") return ride(r, a, track, dt);
  if (r.state === "air") return fly(r, a, track, dt);
  return [];
}
function ride(r: Rider, a: Actions, track: Track, dt: number): SimEvent[] {
  const events: SimEvent[] = [];
  const { trout } = track;
  if (trout && !r.deck && r.x >= trout.x0 && r.x < trout.x0 + 3) {
    r.deck = trout;
    events.push({ type: "deck", deck: trout });
  }
  // The trail's own jumps pass by underneath the trout.
  const onTrout = r.deck?.kind === "trout",
    jump = onTrout ? undefined : track.nextJump(r.x),
    toLip = jump ? jump.lipX - r.x : Infinity;
  // Releasing a loaded pump in the lip window pops (spec §5.3).
  const toLipTime = toLip / Math.max(r.v, 1);
  if (jump && r.pump && !a.pump && r.preload > 0 && toLipTime <= T.popWindow) {
    const perfect = toLipTime <= T.perfectPopWindow;
    r.pop = T.popBoost * r.preload + (perfect ? T.perfectPopBonus : 0);
    r.popLip = jump.lipX;
    events.push({ type: "pop", perfect });
  }
  r.preload = a.pump ? Math.min(1, r.preload + dt / T.preloadSeconds) : 0;
  r.pump = a.pump;
  r.wobble = Math.max(0, r.wobble - dt);
  balance(r, a, dt, events);
  if (r.deck && r.x >= r.deck.x1) r.deck = undefined;
  const surface = r.deck?.line ?? track,
    slope = surface.slopeAt(r.x),
    norm = Math.sqrt(1 + slope * slope),
    sin = slope / norm,
    cos = 1 / norm;
  r.v += (-T.gravity * sin - T.rollingResistance - T.drag * r.v * r.v) * dt;
  // On a lip face, holding pump only loads the pop; while wobbling, PJ can't pump. Pumping can't push past maxSpeed,
  // but gravity can carry PJ faster (up to hardSpeed), so descents and climbs trade speed without losing it.
  // Pumping the flats also claws back a share of the rolling losses: a little help, never a free ride.
  // One press is one push: it runs out, then holding on only drags until PJ lets go.
  if (a.pump && toLip > T.lipFace && !r.wobble && !r.wheelie) {
    if (r.stroke > 0) {
      const before = r.v;
      r.v = boost(r.v, (T.pumpGain * -sin * T.curvatureFactor + T.pumpPush * (T.rollingResistance + T.drag * r.v * r.v)) * dt, T.maxSpeed);
      r.gained += r.v - before;
      r.stroke = Math.max(0, r.stroke - dt);
    } else r.v -= T.pumpTire * dt;
  } else if (!a.pump || r.wheelie) {
    if (r.gained >= T.pumpGood) events.push({ type: "pump", gain: r.gained });
    r.gained = 0;
    r.stroke = Math.min(T.pumpStroke, r.stroke + T.pumpRecover * dt);
  }
  if (onTrout && r.v < T.troutSpeed) r.v = Math.min(T.troutSpeed, r.v + 40 * dt);
  r.v = clamp(r.v, 0, T.hardSpeed);
  const nx = r.x + r.v * cos * dt;
  r.distance += r.v * dt;
  if (onTrout && r.deck && nx >= r.deck.x1) {
    // The tail flicks PJ onto the next good landing.
    const { x1, line } = r.deck,
      y = line.heightAt(x1 - 1e-6),
      arc = slingArc(track, x1, y, airGravity(r));
    endWheelie(r, events);
    if (arc) {
      Object.assign(r, { ...freshAir(), x: x1, y, pitch: line.angleAt(x1 - 1e-6) } satisfies Partial<Rider>);
      sling(r, arc);
      r.place = "trout";
      events.push({ type: "flick" });
      return events;
    }
  }
  if (jump && nx >= jump.lipX && r.v >= T.minLaunchSpeed) {
    endWheelie(r, events);
    const angle = track.angleAt(jump.lipX - 1e-6),
      manual = r.popLip === jump.lipX,
      // Every lip gives some lift; a manual pop replaces it with more.
      boost = manual ? r.pop : T.autoPop,
      y = track.heightAt(jump.lipX),
      vx = r.v * Math.cos(angle),
      up = r.v * Math.sin(angle) + boost,
      high = manual ? highArc(jump, jump.lipX, y, vx, up, airGravity(r)) : undefined,
      vy = high?.vy ?? up,
      flown = high?.vx ?? steer(jump, jump.lipX, y, vx, up, track, airGravity(r));
    Object.assign(r, {
      ...freshAir(),
      x: jump.lipX,
      y,
      vx: flown,
      heldBack: Math.max(0, vx - flown),
      vy,
      pitch: angle,
      lipX: jump.lipX,
      popped: manual,
      state: "air",
    } satisfies Partial<Rider>);
    events.push({ type: "takeoff", speed: r.v });
    return events;
  }
  r.x = nx;
  const on = r.deck && nx < r.deck.x1 ? r.deck.line : track;
  r.y = on.heightAt(nx);
  r.pitch = on.angleAt(nx) + r.wheelie * r.tilt * T.wheelieAngle;
  if (r.popLip < r.x) {
    r.pop = 0;
    r.popLip = NaN;
  }
  r.stall = r.v < T.stallSpeed ? r.stall + dt : 0;
  if (r.stall >= T.stallSeconds) {
    r.state = "stalled";
    events.push({ type: "stalled" });
  }
  return events;
}
/** Riding on one wheel: holding tips the bike farther, letting go drops it, and the middle never quite holds still. */
function balance(r: Rider, a: Actions, dt: number, events: SimEvent[]) {
  const dir = Math.abs(a.spin) > T.wheelieSpin ? -Math.sign(a.spin) : 0;
  if (!r.wheelie) {
    if (!dir || r.wobble) return;
    Object.assign(r, { wheelie: dir, tilt: 0.1, wheelieTime: 0 });
  }
  r.wheelieTime += dt;
  r.tilt += ((dir === r.wheelie ? T.wheelieUp : -T.wheelieDown) + (r.tilt - 0.5) * T.wheelieTip) * dt;
  if (r.tilt >= 1) {
    r.wobble = T.wobbleSeconds;
    endWheelie(r, events, true);
  } else if (r.tilt <= 0) endWheelie(r, events);
}
function endWheelie(r: Rider, events: SimEvent[], looped = false) {
  if (r.wheelie && (looped || r.wheelieTime >= T.wheelieMin)) events.push({ type: "wheelie", dir: r.wheelie > 0 ? "back" : "front", seconds: r.wheelieTime, looped });
  r.wheelie = r.tilt = r.wheelieTime = 0;
}
/** A popped jump with a high line goes up to it, with whatever extra kick that takes; undefined = no high line, or too slow. */
export function highArc(jump: Jump, x0: number, y0: number, vx: number, vy: number, gravity: number) {
  if (!jump.deck || Math.hypot(vx, vy) < T.deckSpeed) return undefined;
  const dx = jump.deck.x0 + 1.5 - x0,
    drop = y0 - jump.deck.line.heightAt(jump.deck.x0 + 1.5);
  for (let lift = vy; lift <= vy + T.deckKick; lift += 0.25) {
    const disc = lift * lift + 2 * gravity * drop;
    if (disc < 0) continue;
    const fall = Math.sqrt(disc),
      v = (dx * gravity) / (lift + fall);
    // Fast enough to get there, and coming down steeper than the ramp's own nose, so PJ lands on it and not into it.
    if (v <= vx * (1 + T.steer) && fall / v > 0.78) return { vx: v, vy: lift };
  }
  return undefined;
}
/**
 * Lip magnetism: adjusts horizontal speed (never lift) so an arc from (x0, y0) comes down on the landing ramp, at the
 * point nearest PJ's natural arc: faster riders land farther along it but never past it. (High lines: see highArc.) Lift still decides airtime (and so tricks) and the landing angle.
 */
export function steer(jump: Jump, x0: number, y0: number, vx: number, vy: number, track: Track, gravity: number = T.airGravity) {
  const aim = jump.aim;
  if (!aim) return vx;
  /** Horizontal speed that brings the arc down at (x, y). */
  const need = (x: number, y: number) => {
    const disc = vy * vy + 2 * gravity * (y0 - y);
    return disc < 0 ? NaN : ((x - x0) * gravity) / (vy + Math.sqrt(disc));
  };
  let best = vx;
  const help = T.steer + (T.steerDeep - T.steer) * Math.min(1, jump.lipX / T.steerDeepAt),
    end = jump.rampEnd ?? jump.landX;
  for (let i = 0; i <= 8; i++) {
    const x = jump.landX + ((end - jump.landX) * i) / 8,
      v = need(x, i ? track.heightAt(x) : aim.landY);
    if (Number.isNaN(v)) return vx;
    if (i === 0 || Math.abs(v - vx) < Math.abs(best - vx)) best = v;
  }
  return clamp(best, vx * (1 - T.steerSlow), vx * (1 + help));
}
/** Seconds until PJ comes down on the trail (or the trout) if nothing changes, looking up to `far` s ahead. */
export function timeToGround(r: Rider, track: Track, far = 3) {
  const g = airGravity(r),
    { trout } = track;
  for (let t = 0; t < far; t += 0.04) {
    const x = r.x + r.vx * t,
      over = trout && x >= trout.x0 && x < trout.x1 ? trout.line : track;
    if (r.y + r.vy * t - 0.5 * g * t * t < over.heightAt(x) && r.vy < g * t) return t;
  }
  return far;
}
/** The tricks that were on show long enough to count. */
export const shown = (tricks: AirTrick[]): Trick[] => tricks.filter((t) => t.seconds >= T.trickMin).map((t) => ({ kind: "trick", ...t }));
/** Runs the TRICK button for an air; true when a new trick starts. Rides call this too, so PJ can show off while carried. */
export function trickStep(r: Rider, a: Pick<Actions, "tap" | "hold">, dt: number, carried = false) {
  const g = airGravity(r),
    toTop = r.vy / g;
  return showTricks(
    r,
    a.tap,
    a.hold,
    {
      phase: carried ? "top" : toTop > 0.3 ? "up" : toTop > -0.35 ? "top" : "down",
      hang: carried ? 9 : 2 * (r.airTime + toTop),
      flipping: Math.abs(r.omega) > 2,
      lake: r.gravity === T.lakeGravity,
      place: r.place,
    },
    r.strange,
    dt,
  );
}
function fly(r: Rider, a: Actions, track: Track, dt: number): SimEvent[] {
  const events: SimEvent[] = [];
  // Late pop: letting go just after leaving the lip still counts (arcade grace).
  if (!r.popped && r.airTime <= T.latePop && r.pump && !a.pump && r.preload > 0) {
    r.vy += Math.max(0, T.popBoost * r.preload - T.autoPop);
    r.popped = true;
    const jump = track.nextJump(r.lipX);
    if (jump) {
      const vx = r.vx + r.heldBack;
      const high = highArc(jump, r.x, r.y, vx, r.vy, airGravity(r));
      r.vx = high?.vx ?? steer(jump, r.x, r.y, vx, r.vy, track, airGravity(r));
      r.vy = high?.vy ?? r.vy;
      r.heldBack = Math.max(0, vx - r.vx);
    }
    events.push({ type: "pop", perfect: false });
  }
  r.pump = a.pump;
  r.airTime += dt;
  // A still, held thumb tucks PJ into a dive; letting go floats. Legs recover in the air.
  const g = airGravity(r) * (a.pump && !r.slung && r.airTime > T.diveAfter && Math.abs(a.spin) < T.diveSpin ? T.diveGravity : 1);
  if (!a.pump) r.stroke = Math.min(T.pumpStroke, r.stroke + T.pumpRecover * dt);
  if (trickStep(r, a, dt)) events.push({ type: "trick", id: r.trick, nth: r.airTricks.length, flipped: r.airTricks.at(-1)!.flipped });
  // Flips carry on underneath whatever PJ is doing.
  r.omega += (-a.spin * T.spinRate - r.omega) * Math.min(1, dt * T.spinResponse);
  if (Math.abs(a.spin) < 0.1 && Math.abs(r.omega) < 1) {
    const toPath = wrapAngle(Math.atan2(r.vy, r.vx) - r.pitch);
    r.pitch += clamp(toPath, -T.assistRate * dt, T.assistRate * dt);
  }
  r.pitch += r.omega * dt;
  r.spun += r.omega * dt;
  const done = Math.floor((Math.abs(r.spun) + T.flipTolerance) / TAU);
  if (done > Math.abs(r.flips)) {
    r.flips = Math.sign(r.spun) * done;
    events.push({ type: "flip", dir: r.spun > 0 ? "back" : "front", total: done });
  }
  const rising = r.vy > 0;
  // Exact for constant gravity, so the flight matches the parabola jumps are designed around.
  r.x += r.vx * dt;
  const wasX = r.x - r.vx * dt,
    wasY = r.y;
  r.y += (r.vy - 0.5 * g * dt) * dt;
  r.vy -= g * dt;
  r.distance += Math.hypot(r.vx, r.vy) * dt;
  if (rising && r.vy <= 0 && Number.isNaN(r.apexTime)) r.apexTime = r.airTime;
  // Decks only catch PJ from above.
  const overTrout = track.trout && r.x >= track.trout.x0 && r.x < track.trout.x1,
    deck = overTrout ? track.trout : track.nextJump(r.lipX)?.deck,
    onDeck = deck && r.x >= deck.x0 && r.x < deck.x1 && r.y <= deck.line.heightAt(r.x) && wasY >= deck.line.heightAt(Math.max(wasX, deck.x0)) - 0.05,
    surface = onDeck ? deck.line : track,
    ground = surface.heightAt(r.x);
  if (r.y > ground) return events;
  r.y = ground;
  const angle = surface.angleAt(r.x),
    err = Math.abs(wrapAngle(r.pitch - angle)),
    along = (r.vx + r.heldBack) * Math.cos(angle) + r.vy * Math.sin(angle),
    impact = r.vx * Math.sin(angle) - r.vy * Math.cos(angle);
  let bail: BailReason | undefined;
  if (err > T.landSketchy) bail = "sideways";
  else if (angle > T.downslope && impact > T.huckImpact) bail = angle > T.upslope ? "cased" : "huck";
  if (bail) {
    r.state = "bailed";
    events.push({ type: "bail", reason: bail });
    return events;
  }
  // Touching down mid-trick is forgiven, but it's never better than sketchy.
  const grade: Grade =
    r.trickBlend > 0
      ? "sketchy"
      : err <= T.landPerfect && angle <= T.downslope
        ? "perfect"
        : err <= T.landButtery
          ? "buttery"
          : err <= T.landClean
            ? "clean"
            : "sketchy";
  const tricks: Trick[] = [];
  if (r.flips) tricks.push({ kind: "flip", dir: r.flips > 0 ? "back" : "front", n: Math.abs(r.flips) });
  tricks.push(...shown(r.airTricks));
  const v = clamp(boost(grade === "perfect" ? Math.hypot(r.vx + r.heldBack, r.vy) : Math.max(0, along), T.landSpeed[grade] + (tricks.length ? T.trickSpeed : 0), T.maxSpeed), 0, T.hardSpeed),
    // A throw can arrive far faster than the next jump was built for, so it settles to about the trail's own pace.
    pace = r.slung && !overTrout ? track.paceAt(r.x) : undefined;
  Object.assign(r, {
    // Landing any trick kicks a little extra speed in: stunts get you speed.
    // A perfect landing gives back everything the lip held back or the impact took.
    v: pace ? clamp(v, pace, pace * T.slingPace) : v,
    wobble: grade === "sketchy" ? T.wobbleSeconds : 0,
    pitch: angle,
    omega: 0,
    trick: -1,
    trickBlend: 0,
    queued: false,
    preload: 0,
    gained: 0,
    deck: onDeck ? deck : undefined,
    slung: false,
    stall: 0,
    state: "riding",
  } satisfies Partial<Rider>);
  events.push({ type: "land", grade, tricks, airTime: r.airTime, angleError: err, apexTime: r.apexTime });
  if (onDeck) events.push({ type: "deck", deck });
  return events;
}
