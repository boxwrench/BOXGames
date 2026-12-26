# Trick Lines: Design

**Date:** 2026-12-24 · **Status:** approved by the user, who added "mobile is primary hardware"

## Why

The user: "the actual bike riding is boring, I put up with it to see new visuals; it can be too hard or too easy
depending on some small factors." They chose the trick-line approach, "but not just one trick", and the wacky surreal
element stays.

Robot riders on 60 seeds, stopped at 3,000 m, confirm it:

| Rider | Finished | Median |
|---|---|---|
| no input | 0/60 | 435 m |
| holds pump forever | 60/60, nearly all "perfect" | 3,000 m |
| perfect pop every jump | 0/60 | 744 m |
| backflip every jump | 11/60 | 2,106 m |

Flow raises the speed cap, so skilled riders overshoot by 5–7 m, land flat and stall. With Flow left out of the
simulation, the perfect-pop and backflip riders never crash or stall.

## Goals

- Something worth doing every second, on the ground and in the air.
- Many tricks. Variety beats repetition, always.
- Playing better never makes a run end sooner. Holding one button never plays the game.
- Easy to pick up with two thumbs. Phones are the primary hardware; keyboard and gamepad follow.

**Non-goals:** new looks for each zone, collectable lures, challenges and unlocks (each a later project); balance
physics; multiplayer.
**Anti-goals:** a trick list to memorise before it's fun; punishing crashes; a more normal, less weird game.

## Approaches

1. **Tune only:** fair and small, but still nothing to do between jumps.
2. **Trick lines (chosen by the user):** the tuning plus tricks that link across jumps. More scoring and HUD work.
3. **Full balance physics:** deepest, but fiddly on touch, unforgiving, and needs rebuilt trails.

## Phone first

- Every move is designed for two thumbs, then mapped to keys. Left thumb: pump, dive, spin, balance. Right thumb: tricks.
- The left thumb works anywhere on the left half of the screen, not just on the drawn pad. It never drags:
  flips and wheelies have their own ↺ / ↻ buttons beside it. Nothing needs a third finger.
- The cast button appears only when a target is in reach, so there are normally three buttons, not four.
- Timing windows are tuned with touch delay in mind. Buttons are at least 64 px and clear of the safe areas.
- PJ and the next landing must both be readable on a phone, in landscape and portrait. HUD text is sized there first.
- Good pumps, landings and snags vibrate where the device supports it (iOS Safari may not).
- Target 60 fps on a mid-range phone; new effects step down with the existing quality control.
- Each stage passes `scripts/mobile.mjs` with real touch events, then the user plays it on their own phone.

## 1. Riding

- **Pump is a stroke.** A press gives up to 0.6 s of push, best when it covers a downslope. Holding longer adds drag.
  Let go to recharge. A well-timed stroke shows "PUMP!" and extends the line.
- **Float or dive.** Holding pump in the air tucks PJ into a dive (gravity ×1.6); letting go floats. Dive starts
  0.25 s after takeoff, so late pops still work.
- **Speed is safe.** Flow no longer raises the speed cap. Landings are solved for the whole reachable range of
  takeoff speed and lift, so going fast lands farther, never flat, unless the player dives or tricks into trouble.
- **High lines.** Some jumps have a one-way deck above the run-out (dock, log, parked boat). Speed plus float reaches
  it; it pays a bonus and rolls back down to the trail. Missing it just means the normal landing.
- **Less autopilot.** Self-levelling is halved and is off while spinning or grabbing.

## 2. Tricks

A grab button plus the direction held when it's pressed picks the trick, giving nine without new buttons.

| Button | Alone | + back (←) | + forward (→) |
|---|---|---|---|
| 🐟 | Superman | Can-Can | Belly Flop |
| 🎣 | Tailwhip | Barspin | Propeller (the bike spins like a boat prop) |
| 🐠 | No-Hander | Toboggan | Fish Slap (PJ pulls out a bluegill and slaps the air) |

- Flips and frontflips stay, and mix with every grab. Existing named combos accept any trick from the same button;
  about ten new fishing names cover the new mixes.
- **Ground tricks:** hold ← for a wheelie, → for a nose wheelie (touch: the ↺ / ↻ buttons, which replaced dragging the pump thumb on 2026-12-25 after a real-phone try). Balance drifts, so feather
  it. Losing balance drops the wheels and ends the line; it isn't a crash.
- **Staleness:** within one line, a repeated trick pays 100 %, 60 %, 30 %, then 10 %, and only its first use raises
  the multiplier.

## 3. The line

- Every trick adds points to the line and each new one adds +1 to its multiplier.
- Wheelies and well-timed pumps carry it between jumps. After 1.2 s of plain riding, it banks.
- A sketchy landing halves the line. A snag loses it.
- The HUD shows one line readout: tricks, points × multiplier, and a draining timer. Big messages share one slot with
  priorities, so "HANG TIME" can't cover an omen title.
- Best scores use a new save slot; the old best is shown as "Old-school best". The Jeremy Wade threshold is reset so he
  is about as rare as now.

## 4. Mistakes

- The first crash or stall is a **snag**: PJ tumbles, loses the line and all Flow, and is set rolling again at 10 m/s.
  After a stall, Dad Bluegill gives the shove.
- Another within the snag window ends the run with the full yard sale. The window is 10 s at the start and grows to
  25 s by 2,500 m, shown by a frayed fishing line on the HUD.

## 5. The cast and playable omens

- **Cast** (a touch button that appears when a target is in reach / Shift / RB): costs two Flow bars, hooks a target in reach and slingshots PJ into a
  second air, with more trick time. Targets (birds, bobbers, passing fish) sit above some jumps. With no target in
  reach, it costs nothing.
- **Giant hook:** cast at it to be reeled into the sky for a long trick air, then dropped onto a safe landing.
- **Land Trout:** its back surfaces as a high line PJ can ride.
- **The Sky Is a Lake:** PJ rides underwater, with slow, floaty air and swimming trick poses.
- Omens may now change physics. Every one must return PJ to a landing checked in simulation, as the Pikeminnow
  Rocket already does (`sim/slipstream.ts`). Other omens stay as they are.

As built (2026-12-26): every throw is solved backwards from the landing ramp's own angle (`sim/sling.ts`), so it always
arrives lined up, and PJ rides away at the trail's own pace. The hook is free to cast at and lets go 45 m up for about
5 s of tricks. The trout (`sim/trout.ts`) rises under the trail for 90 m, and its tail throws PJ onto a landing. The hook
now comes at 1,000 m, before the fish rain, so more runs meet a playable omen. `?omen=giantHook` (or `landTrout`,
`lakeSky`) summons one every 25 s to try it.

**One TRICK button (2026-12-26), replacing the nine fixed grabs.** Three buttons times three directions was a list to
memorise and kept tricks realistic. Now one button is mashed and the game picks by context and strangeness (0 to 2: taps
this air, plus depth and being on fire). Taps show 0.3 s, holding milks one trick for growing points, flips carry on
underneath, and touching down mid-trick is still sketchy, so knowing when to stop is the skill (the button turns to
LAND! 0.5 s out). Robots check it: careful mashing beats mashing into the ground.

## 6. Checks

Automated, on many seeds, with robot riders that include Flow, scoring and snags:

- holding pump forever: median under 800 m
- perfect pops go at least as far as ordinary pops
- a "sloppy human" (±80 ms timing error): median 600–1,500 m
- a varied rider outscores a one-trick rider at least 3 to 1
- no landing at any reachable speed is flat unless the rider dived or was still spinning
- every cast, high line and omen ends in a rideable landing

Then the phone browser checks, followed by desktop. Robots can't judge fun, so the user plays each stage.

## Order

1. **Riding and mistakes** (sections 1 and 4)
2. **Tricks and the line** (sections 2 and 3)
3. **The cast and playable omens** (section 5)

Each stage is playable on its own and waits for the user's verdict. Zone looks come next, as a separate design.

## Left to the builder

Exact tuning within the checks above, trick poses, new combo names, deck art, HUD styling and sounds. Numbers in this
document are starting points, except for those in section 6. `track`, `sim` and `score` stay free of three.js and the DOM.
