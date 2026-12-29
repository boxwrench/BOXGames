# PJ's Dirt Jumper

**Play:** https://boxwrench.github.io/BOXGames/pj-dirt-jumper/ (deployed by `.github/workflows/pages.yml` on every push to `main` that touches this folder).

Endless side-on arcade dirt jumping. PJ — a sendy teen who'd rather be fishing — pumps, pops and flips down a seeded trail. Stunts give speed; speed gives bigger stunts.

**What's in it:** scoring, fishing-named combos, Flow meter, slang callouts, particles, slow-mo, yard-sale crashes, golden-hour art and a synth soundtrack: a rotating setlist (skate punk, surf, ska, chiptune, d-beat, sludge; synthwave in the rocket's slipstream), each song in its own key with intro, verses, choruses and a breakdown, layering up with Flow. Press **N** for the next song (`src/audio/music.ts`). Levels are matched per style (`node --import tsx scripts/loudness.mjs`) with a leveler on the music bus. Design: [docs/specs](docs/specs/2026-09-22-pj-dirt-jumper-design.md).

## Run

```sh
npm install
npm run dev      # http://127.0.0.1:5200/
npm test         # physics, generator + fairness (200 seeds x 3 km) tests
npm run smoke    # headless screenshots (dev server must be running)
npm run build
```

## Controls

| | Keyboard | Touch | Gamepad |
|---|---|---|---|
| Pump (push down a slope, then let go; holding on slows you) | Space (or S) | hold left half | A |
| Pop (let go on the lip) | release Space | lift thumb | release A |
| Dive (let go to float) | hold Space in the air | hold still in the air | hold A |
| Backflip / frontflip | ← / → (A / D) | ↺ / ↻ buttons | left stick |
| Tricks: mash for more, hold to milk one, stop when it says LAND! | ↑ or ↓ (W / J / K / L) | 🐟 TRICK button | X, Y or B |
| Wheelie / nose wheelie (feather it, or PJ loops out) | ← / → while riding | ↺ / ↻ while riding | left stick |
| Cast at something in reach (costs 1 Flow; the first of a run and the giant hook are free) | Shift, C or E | 🪝 button, when it appears | RB |
| Restart | R / Enter | button | — |

Land with the bike lined up with the slope; stop doing tricks before touchdown. Where a POP! sign stands by the lip, any real pop at 40 km/h or more goes up to a **high line** (dock, log or boat); stay low and it floats up out of the way. The first crash or stall is a **snag**: PJ loses Flow and rides on, but another before the frayed line mends (10–25 s) ends the run. **M** mutes. `?autopilot` lets the reference bot ride (`?autopilot=tricks` mashes tricks).

**One TRICK button.** Nobody picks a trick: each tap does whatever suits the moment (going up, at the top, coming down, mid-flip, underwater, off the trout, on the hook, behind the rocket), and the more taps in one air, the stranger they get: No-Hander, Quick Nap, Picnic, Bath Time, Three-PJ Pinwheel. It works through ones you haven't seen lately, and airs get made-up names ("Rubbery Picnic"). The list and the picker are in `src/sim/tricks.ts`, poses in `src/render/trickPoses.ts`, props in `src/render/trickProps.ts`.

**Casting:** bobbers, rubber ducks and fish hang over some jumps. Hook one in mid-air and it slings PJ into a second air that always lines up with a landing.

**Trick Lines** is complete: riding and snags; tricks, wheelies and the line; casting and playable omens. Design: [docs/specs](docs/specs/2026-12-24-trick-lines-design.md).

## Deep water

Going further pays. Milestones at 300, 600, 1,000, 1,500, 2,000, 2,600, 3,300, 4,000 m (then every 800 m) pay a growing bonus and raise the depth multiplier (up to ×2). Each summons an omen, stranger the deeper you go: Bobber Moon, a Proud Bluegill ("I'm proud of you, son." — then he keeps dropping by as Dad Bluegill with 1950s advice), a giant hook fishing for you (cast at it to be reeled into the sky), a Land Trout (ride its back; the tail flicks you off), the Bass God (lightning, ×2 score), The Sky Is a Lake (swim through slow, floaty air), It's Raining Bait (catch fish with your face), The Tackle Box Opens (snag giant lures), Worm Rapture, and the Bass God's son. Big airs sometimes summon the **Pikeminnow Rocket**, which tows PJ through a hyperspace slipstream far down the trail. `?omen=giantHook`, `landTrout` or `lakeSky` summons one soon after the start and every 25 s. Dev: `game.launchRocket()`, `node scripts/rocket.mjs`. Reaching 1,000,000, and every personal best after that, ends the run with **Jeremy Wade** rolling onto the results screen with one of his book quotes (cycled, credited, spoken in a British voice where the device has one; `game.showWade()`, `node scripts/wade.mjs`). The narrator, Dad Bluegill and Wade each get a different device voice (`src/audio/voices.ts`). Dev: `game.summon("bassSon")`, `node scripts/omens.mjs`, `node scripts/art.mjs`.

## Scoring

Distance plus banked **lines** (`src/score/line.ts`). Tricks add points (flip 500 / double 1,200 / triple 2,000, one tap 35 / 60 / 90 by weirdness, more and more for holding, wheelies 40 per 0.1 s, perfect pop +150; Perfect landings ×1.5, Buttery ×1.2), and each *different* trick adds +1 to the multiplier. Repeats pay 100 / 60 / 30 / 10 % and buy less time. After 1.2 s of plain riding the line banks: points × multiplier × Flow (1 + 0.5 per level) × depth and omens. Pumps and wheelies keep it alive, a sketchy landing halves it, a crash loses it. Landing any trick kicks in +1.5 m/s, and pumping the flats claws back 60 % of rolling losses (a little help, never a free ride). Perfect/Buttery landings fill Flow; at 5 you're ON FIRE. Famous mixes include Bluegill Backflip, The Double Hookset, Full Tackle Box, Flipped Fillet, Outboard Motor and Department of Fish & Weird (`comboName` in `src/score/score.ts`). `node scripts/poses.mjs` shoots every pose.

`?seed=123` rides a specific trail; the default is today's Daily Line.

## Install it (web app)

The game is an installable web app: on Android, Chrome offers **Install** (there's also a button on the title screen);
on iPhone or iPad, Safari → **Share** → **Add to Home Screen**. Installed, it gets its own icon, runs full screen and
plays offline. The build writes `sw.js` (see `vite.config.ts` and `src/sw-template.js`), which caches every game file
and is versioned by their content, so each deploy reaches players on their next launch. Manifest and icons live in
`public/`.

## Mobile

`node scripts/mobile.mjs` (dev server running) drives emulated phones and a tablet in portrait and landscape with real
touch events: title and results fit on screen, SEND IT / SEND IT AGAIN taps work, the pump pad, flip and TRICK
buttons respond, HUD controls don't overlap. Name devices to check only those (`node scripts/mobile.mjs "Pixel 7"`). Slow devices step the render resolution down automatically, then drop
shadows (`src/render/quality.ts`). Audio and speech unlock on the first tap, including iOS Safari.

