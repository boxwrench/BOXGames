import { test } from "node:test";
import assert from "node:assert/strict";
import { createRider, step, NO_ACTIONS, type Actions, type Rider, type SimEvent } from "./rider";
import { TrackGen } from "../track/generate";
import { botActions } from "./bot";
import { Track } from "../track/track";
import { TRICKS, pickTrick, trickId, type Moment } from "./tricks";
import { T } from "../tuning";
const dt = 1 / T.simHz,
  TAU = Math.PI * 2,
  deg = Math.PI / 180;
function line(slope: number) {
  const t = new Track();
  t.add({ x: -1000, y: -1000 * slope, m: slope });
  t.add({ x: 1000, y: 1000 * slope, m: slope });
  return t;
}
/** Flat run-in to a 35° lip at x = 20, then a pit. */
function kicker() {
  const t = new Track();
  t.add({ x: -100, y: 0, m: 0 });
  t.add({ x: 14, y: 0, m: 0 });
  t.add({ x: 20, y: 1.5, m: 0.7 });
  t.add({ x: 26, y: -1, m: 0 });
  t.add({ x: 400, y: -1, m: 0 });
  t.jumps.push({ kind: "double", lipX: 20, landX: 30 });
  return t;
}
function run(r: Rider, track: Track, actions: (r: Rider) => Actions, seconds: number, until?: (r: Rider) => boolean) {
  const events: SimEvent[] = [];
  for (let i = 0; i < seconds * T.simHz && !until?.(r); i++) events.push(...step(r, actions(r), track, dt));
  return events;
}
const riding = (x: number, v: number) => Object.assign(createRider(), { x, v });
const flying = (over: Track, init: Partial<Rider>) => Object.assign(createRider(), { state: "air", x: 0, y: over.heightAt(0) + 0.001, ...init } as Partial<Rider>);
test("crossing a lip launches along the lip angle", () => {
  const t = kicker(),
    r = riding(15, 12),
    events = run(r, t, () => NO_ACTIONS, 2, (r) => r.state === "air");
  assert.equal(r.state, "air");
  assert.ok(events.some((e) => e.type === "takeoff"));
  assert.equal(r.x, 20);
  assert.ok(Math.abs(r.vy - r.vx * 0.7 - T.autoPop) < 0.05, `lift ${r.vy - r.vx * 0.7}`);
});
test("releasing pump in the perfect window pops hard", () => {
  const t = kicker(),
    r = riding(15, 12),
    events = run(r, t, (r) => ({ ...NO_ACTIONS, pump: 20 - r.x > 0.2 }), 2, (r) => r.state === "air");
  assert.deepEqual(events.find((e) => e.type === "pop"), { type: "pop", perfect: true });
  assert.ok(r.vy - r.vx * 0.7 > T.popBoost + T.perfectPopBonus - 0.3, `pop added ${r.vy - r.vx * 0.7}`);
});
test("releasing before the window does nothing", () => {
  const t = kicker(),
    r = riding(15, 12),
    events = run(r, t, (r) => ({ ...NO_ACTIONS, pump: 20 - r.x > 6 }), 2, (r) => r.state === "air");
  assert.ok(!events.some((e) => e.type === "pop"));
  assert.ok(Math.abs(r.vy - r.vx * 0.7 - T.autoPop) < 0.05, "only the automatic pop");
});
test("the pop window is measured in time, so it is as wide at speed", () => {
  const t = kicker(),
    r = riding(15, 12),
    // Release ~0.25 s before the lip: outside the old 1.2 m window at this speed, inside the 0.3 s one.
    events = run(r, t, (r) => ({ ...NO_ACTIONS, pump: (20 - r.x) / r.v > 0.25 }), 2, (r) => r.state === "air");
  assert.deepEqual(events.find((e) => e.type === "pop"), { type: "pop", perfect: false });
});
test("letting go just after leaving the lip still pops", () => {
  const t = kicker(),
    r = riding(15, 12);
  run(r, t, () => ({ ...NO_ACTIONS, pump: true }), 2, (r) => r.state === "air");
  const vy = r.vy,
    held = run(r, t, () => ({ ...NO_ACTIONS, pump: true }), 0.05),
    late = run(r, t, () => NO_ACTIONS, 0.02);
  assert.equal(held.length, 0);
  assert.deepEqual(late[0], { type: "pop", perfect: false });
  assert.ok(r.vy > vy - T.airGravity * 0.08 + T.popBoost - T.autoPop - 0.2, `vy ${r.vy} from ${vy}`);
});
test("the late-pop grace runs out", () => {
  const t = kicker(),
    r = riding(15, 12);
  run(r, t, () => ({ ...NO_ACTIONS, pump: true }), 2, (r) => r.state === "air");
  run(r, t, () => ({ ...NO_ACTIONS, pump: true }), T.latePop + 0.05);
  assert.ok(!run(r, t, () => NO_ACTIONS, 0.05).some((e) => e.type === "pop"));
});
test("too slow to launch rolls over the lip", () => {
  const t = kicker(),
    r = riding(19.99, 2.5);
  step(r, NO_ACTIONS, t, dt);
  assert.equal(r.state, "riding");
});
test("flight is ballistic under airGravity", () => {
  const t = line(0),
    r = flying(t, { y: 100, vx: 10, vy: 0 });
  run(r, t, () => NO_ACTIONS, 0.5);
  assert.ok(Math.abs(r.vy + T.airGravity * 0.5) < 0.1);
  assert.ok(Math.abs(r.x - 5) < 0.1);
});
test("holding back spin completes a backflip and reports it", () => {
  const t = line(0),
    r = flying(t, { y: 100, vx: 5 }),
    events = run(r, t, () => ({ ...NO_ACTIONS, spin: -1 }), 1.2);
  assert.ok(r.spun > TAU - T.flipTolerance);
  assert.deepEqual(events.find((e) => e.type === "flip"), { type: "flip", dir: "back", total: 1 });
});
test("a slightly short rotation still counts as a flip", () => {
  const t = line(0),
    r = flying(t, { y: 100, vx: 5, spun: TAU - 0.3 }),
    events = run(r, t, () => NO_ACTIONS, dt);
  assert.equal(r.flips, 1);
  assert.equal(events[0]?.type, "flip");
});
test("a tap shows one trick and puts it away by itself; holding keeps it going", () => {
  const go = (hold: boolean) => {
    const r = flying(line(0), { y: 100, vx: 5 });
    run(r, line(0), (r) => ({ ...NO_ACTIONS, tap: !r.airTricks.length, hold }), 1);
    return r;
  };
  const tapped = go(false),
    held = go(true);
  assert.equal(tapped.airTricks.length, 1);
  assert.equal(tapped.trick, -1);
  assert.equal(tapped.trickBlend, 0);
  assert.ok(Math.abs(tapped.airTricks[0].seconds - T.trickTap) < 0.02);
  assert.ok(held.trick >= 0 && held.airTricks[0].seconds > 0.95);
});
test("mashing gives a new trick each time, stranger as it goes, no faster than they can be seen", () => {
  const r = flying(line(0), { y: 100, vx: 5, vy: 6 }),
    events = run(r, line(0), (r) => ({ ...NO_ACTIONS, tap: true }), 1.5),
    ids = r.airTricks.map((k) => k.id);
  assert.equal(new Set(ids).size, ids.length, "no repeats");
  assert.ok(ids.length >= 6 && ids.length <= 1.5 / T.trickGap + 1, `${ids.length}`);
  assert.deepEqual(ids.slice(0, 3).map((i) => TRICKS[i].weird), [0, 1, 2]);
  assert.equal(events.filter((e) => e.type === "trick").length, ids.length);
});
test("tricks and flips happen together", () => {
  const r = flying(line(0), { y: 100, vx: 5 });
  run(r, line(0), () => ({ ...NO_ACTIONS, tap: true, spin: -1 }), 1.2);
  assert.ok(r.flips >= 1);
  assert.ok(r.airTricks.some((k) => k.flipped));
  assert.ok(r.airTricks.some((k) => TRICKS[k.id].id === "pinwheel"), "flipping brings out its own trick");
});
const moment = (m: Partial<Moment> = {}): Moment => ({ phase: "top", hang: 2, flipping: false, lake: false, place: "trail", level: 2, ...m });
test("special places have their own tricks, and those stay there", () => {
  const own: [Partial<Moment>, string[]][] = [
    [{ lake: true }, ["mermaid", "jellyfish"]],
    [{ place: "trout" }, ["trophy"]],
    [{ place: "hook" }, ["bait"]],
    [{ place: "rocket" }, ["figurehead"]],
  ];
  for (const [m, ids] of own) assert.ok(ids.includes(TRICKS[pickTrick(moment(m), [], -1, 0.3)].id));
  const used: number[] = [];
  for (let i = 0; i < 400; i++) {
    const id = pickTrick(moment({ phase: (["up", "top", "down"] as const)[i % 3] }), used, -1, (i * 0.37) % 1);
    used[id] = (used[id] ?? 0) + 1;
    assert.equal(TRICKS[id].only, undefined);
    assert.equal(TRICKS[id].flipping, undefined);
  }
  for (const t of TRICKS) if (!t.only && !t.flipping) assert.ok(used[trickId(t.id)] > 0, `${t.name} never comes up`);
});
test("runs don't open alike: the same jump brings different tricks each time", () => {
  const openings = Array.from({ length: 200 }, (_, n) => {
    const r = Object.assign(flying(line(0), { y: 100, vx: 5, vy: 6 }), { rolls: n * 37 });
    run(r, line(0), () => ({ ...NO_ACTIONS, tap: true }), 1);
    return r.airTricks.slice(0, 4).map((k) => k.id).join();
  });
  assert.ok(new Set(openings).size > 120, `${new Set(openings).size} different openings in 200`);
});
test("something always fits, however small the hop", () => {
  for (const phase of ["up", "top", "down"] as const)
    for (const level of [0, 1, 2])
      for (let last = -1; last < TRICKS.length; last++) {
        const t = TRICKS[pickTrick(moment({ phase, level, hang: 0.4 }), [], last, 0.5)];
        assert.ok(t.weird <= level && !t.only && t !== TRICKS[last]);
      }
});
test("with no input the bike eases toward its flight path", () => {
  const t = line(0),
    r = flying(t, { y: 100, vx: 10, vy: 0, pitch: 0.8 });
  run(r, t, () => NO_ACTIONS, 0.3);
  assert.ok(r.pitch < 0.8 - 0.6, `pitch ${r.pitch}`);
});
/** Drops a rider 1 mm above a straight slope, moving along it at 10 m/s, with the bike offset from the surface angle. */
function touchdown(slope: number, offset: number, init: Partial<Rider> = {}, actions: Actions = NO_ACTIONS) {
  const t = line(slope),
    a = Math.atan(slope),
    r = flying(t, { vx: 10 * Math.cos(a), vy: 10 * Math.sin(a), pitch: a + offset, ...init }),
    events = run(r, t, () => actions, 0.1, (r) => r.state !== "air");
  return { r, events, land: events.find((e) => e.type === "land"), bail: events.find((e) => e.type === "bail") };
}
test("landing grades follow the angle error, and PERFECT needs a downslope", () => {
  const perfect = touchdown(-0.5, 0);
  assert.equal(perfect.land?.type === "land" && perfect.land.grade, "perfect");
  assert.ok(Math.abs(perfect.r.v - 13) < 0.2);
  assert.equal((touchdown(0, 0).land as { grade: string } | undefined)?.grade, "buttery");
  const grade = (o: number) => (touchdown(-0.5, o * deg).land as { grade: string } | undefined)?.grade;
  assert.equal(grade(17), "buttery");
  assert.equal(grade(28), "clean");
  assert.equal(grade(45), "sketchy");
  const sketchy = touchdown(-0.5, 45 * deg);
  assert.equal(sketchy.r.wobble, T.wobbleSeconds);
  assert.ok(Math.abs(sketchy.r.v - 7) < 0.2);
  assert.equal(sketchy.r.state, "riding");
});
test("bails: sideways, huck to flat, casing an upslope", () => {
  assert.deepEqual(touchdown(-0.5, 70 * deg).bail, { type: "bail", reason: "sideways" });
  assert.deepEqual(touchdown(0, 0, { vx: 8, vy: -20 }).bail, { type: "bail", reason: "huck" });
  const up = Math.atan(0.3);
  assert.deepEqual(touchdown(0.3, 0, { vx: 8, vy: -19, pitch: up }).bail, { type: "bail", reason: "cased" });
  assert.equal(touchdown(0, 0, { vx: 8, vy: -20 }).r.state, "bailed");
});
test("forgiving: a hard-ish flat landing or one still mid-trick is only sketchy", () => {
  assert.equal(touchdown(0, 0, { vx: 8, vy: -14 }).r.state, "riding");
  const midTrick = touchdown(-0.5, 0, { trick: 1, trickBlend: 0.5, airTricks: [{ id: 1, seconds: 0.1, flipped: false }] }, { ...NO_ACTIONS, hold: true });
  assert.equal(midTrick.bail, undefined);
  assert.equal((midTrick.land as { grade: string } | undefined)?.grade, "sketchy");
  assert.equal(midTrick.r.trickBlend, 0);
});
test("landing reports the air's tricks", () => {
  const { land } = touchdown(-0.5, 0, { flips: 1, spun: TAU, airTricks: [{ id: 0, seconds: 0.5, flipped: true }, { id: 2, seconds: 0.1, flipped: false }] });
  assert.deepEqual(land && land.type === "land" && land.tricks, [
    { kind: "flip", dir: "back", n: 1 },
    { kind: "trick", id: 0, seconds: 0.5, flipped: true },
  ]);
});
test("landing any trick kicks in a little extra speed", () => {
  const plain = touchdown(-0.5, 0).r.v,
    flipped = touchdown(-0.5, 0, { flips: 1, spun: TAU }).r.v;
  assert.ok(Math.abs(flipped - plain - T.trickSpeed) < 1e-9);
});
test("holding pump dives: PJ comes down sooner than floating", () => {
  const time = (a: Actions) => {
    const t = line(0),
      r = flying(t, { y: 8, vx: 10, vy: 6 });
    run(r, t, () => a, 5, (r) => r.state !== "air");
    return r.airTime;
  };
  assert.ok(time({ ...NO_ACTIONS, pump: true }) < time(NO_ACTIONS) - 0.3);
});
test("a touch flip holds the pad too, and must not dive", () => {
  const t = line(0),
    r = flying(t, { y: 100, vx: 10, vy: 0 });
  run(r, t, () => ({ ...NO_ACTIONS, pump: true, spin: -1 }), 0.6);
  assert.ok(Math.abs(r.vy + T.airGravity * 0.6) < 0.1, `vy ${r.vy}`);
});
test("landing reports the apex time", () => {
  const land = run(flying(line(0), { vx: 10, vy: 5 }), line(0), () => NO_ACTIONS, 3).find((e) => e.type === "land");
  assert.ok(land?.type === "land" && Math.abs(land.apexTime - 5 / T.airGravity) < 0.02);
});
test("light gravity hangs PJ in the air longer and still brings them down on the ramp", () => {
  const ride = (gravity: number) => {
    let air = 0,
      bails = 0,
      lands = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const g = new TrackGen(seed);
      g.ensure(1200);
      const r = createRider();
      Object.assign(r, { y: g.track.heightAt(r.x), gravity });
      for (let i = 0; i < 30 * T.simHz && r.x < 800; i++)
        for (const e of step(r, botActions(r, g.track), g.track, 1 / T.simHz)) {
          if (e.type === "land") (air += e.airTime), lands++;
          if (e.type === "bail") bails++;
        }
    }
    return { air: air / lands, bails, lands };
  };
  const normal = ride(1),
    light = ride(0.6);
  assert.ok(light.air > normal.air * 1.25, `${light.air} vs ${normal.air}`);
  assert.ok(light.bails <= light.lands * 0.02, `${light.bails} bails in ${light.lands} landings`);
});
