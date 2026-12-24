# Trick Lines Stage 1 (Riding and Mistakes) Implementation Plan

> **For agentic workers:** use superpowers:executing-plans, task by task.

**Goal:** Riding that takes timing, never punishes skill, and forgives one mistake.
**Architecture:** Rules live in the pure `sim/` and `track/` modules; `game.ts` and `render/` only present them.
**Tech stack:** TypeScript, three.js, `node --test`, Playwright. No new dependencies.
**Spec:** `docs/specs/2026-12-24-trick-lines-design.md` (sections "Phone first", 1, 4 and 6)

## Global constraints

Two thumbs; buttons ≥ 64 px; every number in `tuning.ts`; `track`, `sim`, `score` free of three.js and the DOM;
nothing committed or pushed (a push to `main` deploys) until the user asks.

## Review focus

- Flipping by touch holds the pad: it must not dive. (Task 1)
- Pump held across the lip and let go late still pops. (Task 1)
- Snagging in a pit or canyon must not strand PJ. (Task 3)
- Snagging during a rocket ride, or on the title screen, must not show results. (Task 4)
- Restarting mid-tumble must clear the tumble. (Task 4)

## Task 1: Pump stroke and dive (`sim/rider.ts`, `sim/bot.ts`, `tuning.ts`)

`Rider.stroke` (s of push left, max `pumpStroke` 0.6, refilled on release); event `{type:"pump", gain}` on letting go of a
well-timed stroke; holding when empty costs `pumpTire`. In the air, `a.pump` with |spin| < `diveSpin` after `diveAfter`
0.25 s multiplies gravity by `diveGravity` 1.6. Flow no longer touches speed. `assistRate` halves.
Tests: one stroke beats coasting and beats holding; an empty hold is slower than coasting; dive lands sooner than float;
drag plus hold does not dive; Flow leaves speed unchanged.

## Task 2: Safe speed and high lines (`track/track.ts`, `track/generate.ts`, `sim/rider.ts`)

`Jump.rampEnd`; `steer()` picks the ramp point nearest the natural arc, so any speed lands on the slope. `Track.decks:
Deck[]` with `{x0, x1, kind, line: Track}`; `Rider.deck`. Perfect pops with enough speed aim at the deck; decks are
one-way and merge into the trail. Event `{type:"deck"}`.
Tests: every takeoff speed × lift lands on a downslope; decks are reachable, optional and rejoin smoothly.

## Task 3: Snags (`sim/snag.ts`)

`snagWindow(distance)`: 10 s → 25 s at 2,500 m. `class Snags { left; mistake(distance): "snag" | "end"; tick(dt) }`.
`recover(r, track, reason)`: back on the trail past the current jump, rolling.
Tests: window values; first snags, second ends, later snags again; recovery is rideable at any point on many seeds.

## Task 4: Present it (`game.ts`, `ui/hud.ts`, `render/trackView.ts`, `lines.ts`, `styles.css`)

Tumble then remount; Dad's shove after a stall; frayed-line HUD; PUMP! and high-line callouts; deck art; vibration;
new tips. One lane for "HANG TIME" and omen titles.

## Task 5: Prove it (`sim/robots.test.ts`, `scripts/mobile.mjs`)

Robot table from spec section 6 that applies to stage 1, then touch checks on every emulated phone, then desktop smoke.
