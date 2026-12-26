# FRONTIER BLOCK

**[Play it](https://boxwrench.github.io/BOXGames/frontier-block/)** on a phone or a computer.

A San Francisco kaiju game. Five AI lab escapees, an endless series of breakable blocks, and a clock you refill by wrecking things. Buildings topple away from you and take their neighbours with them, and every second block Sutro Tower walks into town to object. Vite + TypeScript + vanilla three.js; no physics engine or remote assets. The Ubuntu typeface is bundled with its license in `public/fonts/`.

## Run

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite. `npm run build` typechecks and creates the deployable `dist/` bundle. `npm run preview` serves that bundle. `npm test` checks the rules: scoring, time, combos, rage, dominoes, the boss, missions and seeds. `npm run smoke` plays scripted moments in a real browser at desktop and phone sizes; it needs `npx vite --port 5300` running and Playwright's Chromium installed.

## Controls

- WASD or arrow keys: move relative to the isometric camera.
- Space, Smash, or hold the city canvas: a double-fist slam on whatever is in front of you. The slam also swats drones and knocks their plasma shots back.
- E / Grab: pick up a parked or moving car; press again to throw it at the building or drone most squarely ahead.
- R / Stomp: area attack that also downs nearby drones.
- F / rage bar: when rage is full, go on a RAMPAGE.
- P / Escape: pause or resume.
- Touch: drag anywhere on the left side to move, action buttons on the right, tap the rage bar to rampage.
- Music-note button: toggle synthesized sound and music. Audio starts with the first round.

## How a run works

You start with 45 seconds. Every demolition adds time (+3s on block 1, shrinking by 0.5s per block to a floor of 0.4s). Clearing all sixteen buildings pays 1,000 × block number plus up to 8 seconds, and a taller neighbourhood rises in its place. All of these time bonuses shrink as you go, and the run ends when the clock hits zero.

- **Dominoes:** a finished building falls away from you, along the street grid. The arrow on the ground shows where: gold means it will reach the next building. Three storeys or more can make it across the street, taller ones land harder, and each building in a chain pays 300 more than the last. Soften a row first, then topple the end one.
- **Neighbourhoods:** SoMa at golden hour, Chinatown at dusk, the Mission at night, the Painted Ladies in fog, the Financial District at noon, then round again.
- **Sutro Tower:** turns up on every second block. Step out of the red circle before it stamps (−3s), or lure it so it stamps on buildings for you. Punch it, throw cars at it, or drop a building on it. Felling it pays 3,000 × multiplier and +12s.
- **Rampage powers:** while rampaging, every smash also fires the monster's own power. Astra calls orbital strikes, Fable throws a fan of sunbeams, Gemini hits two buildings at once, Grok burns one long line, and Muse hits everything nearby.
- **Combo:** demolish again within 3.5 seconds to chain. Every two demolitions raises the multiplier, up to ×5. Landed hits stretch a live combo by 0.35s but cannot start one.
- **Rage and RAMPAGE:** hits, demolitions and swatted drones fill the rage bar. A rampage lasts 7 seconds. The monster grows, moves and swings faster, and its stomp recharges instantly. Scores are doubled (up to ×10) and drone fire bounces off.
- **Golden tower:** one per block. It pays triple points and up to +4 extra seconds.
- **Gas stations:** one on block 1, up to three later. They explode and damage the neighbouring lots, so they can chain.
- **Containment drones:** from 12 seconds into block 1, and more on each later block. They orbit, telegraph with a charging red eye, then fire slow plasma. A hit costs 2 seconds and your combo. Swatting one pays 250 × multiplier and up to +1.5s, and a shot you knock back kills its drone.
- **Contracts:** three missions per run, seeded from the block number so challenge links share them. Each pays +750.
- **Monster traits:** Astra's stomp recharges in 4.5s. Fable hits 50% harder but walks a little slower. Gemini grabs from further away and its thrown cars blow up bigger. Grok moves 25% faster. Muse's rage builds 60% faster.

Personal bests are stored per model on this device, along with a lifetime count of flattened buildings. Challenge links preserve the block seed and target score. Scorecards download as 1200×630 PNGs.

The default layout seed is today's UTC date (`YYYYMMDD`). Use `?block=123` to replay a block, or `?block=123&beat=10000` to set a friend's target. New block rolls a new seed. Reduced-motion preferences disable bob, shake, debris, dust, camera punch and expanding rings. Losing the WebGL context pauses the game; resume once it is restored.

## Optional animated models

Place any of these files in `public/assets/`:

```
astra-animated.glb
fable-animated.glb
gemini-animated.glb
grok-animated.glb
muse-animated.glb
```

Open the game with `?models` to use them. The loader checks each chosen model with HEAD first. Missing or failed assets silently retain the complete procedural toy character. Your server should send `.glb` as `model/gltf-binary` or `application/octet-stream` (Vite does). Files must be self-contained binary glTF. Clip names are matched case-insensitively by the substrings `idle`, `run`, and `slash`; missing clips are allowed. Each scene is scaled to the character's configured height, grounded at its minimum Y, and rotated −90° around Y. Export accordingly. Meshes cast shadows; materials use roughness ≥ 0.65 and metalness 0. Collision remains the same height-scaled ellipse for both toy and GLB models.

## Source map

- `src/game.ts`: renderer, simulation, collision, controls, camera
- `src/rules.ts`, `src/topple.ts`, `src/missions.ts`: scoring, time, falling buildings and contracts, with no graphics in them
- `src/city.ts`, `src/buildings.ts`, `src/districts.ts`, `src/landmarks.ts`: streets, buildings, neighbourhood styles, skyline
- `src/atmosphere.ts`: sky, light and fog for each time of day
- `src/boss.ts`, `src/powers.ts`, `src/drone.ts`, `src/people.ts`: Sutro Tower, rampage powers, drones, tiny people
- `src/monster.ts`, `src/sculpts.ts`: roster, traits, animation, optional GLB loading; the five models
- `src/fx.ts`, `src/sound.ts`: pooled effects; synthesized sound and music
- `src/ui.ts`, `styles.css`: menu, HUD, touch controls, sharing, scorecards
- `src/kit.ts`: merges small parts into single meshes, so the city draws quickly
- `src/surfaces.ts`: brick, clapboard, glass, asphalt, shingles and the rest, all drawn by one shader with no image files; also cracks walls and breaks windows as buildings take damage
- `src/quality.ts`: lowers resolution, then shadows, if a device can't keep up

The design notes behind the big upgrade are in [`docs/upgrade-design.md`](docs/upgrade-design.md).

## Visual identity

Each monster is an original character with a nod to a kind of AI lab, sculpted in code (`src/sculpts.ts`) from concept sheets made with an image generator; the sheets for the first four are in [`docs/monsters/`](docs/monsters/).

- **Astra:** a smug one-eyed astronaut with an orbital knot on the chest, a jetpack, and moons round its helmet.
- **Fable:** a polite clay beast whose body is an open storybook, with a sunburst mane, reading glasses and fists of rock.
- **Gemini:** one body, two heads, two moods, crystals down the back, and a rainbow arch that hovers behind them.
- **Grok:** matte black armour, horns, and a burning X for a face.
- **Muse:** a fluffy white plush with a scarf tied in an infinity loop, paint on its paws and very small fangs.

Tails, scarves and bookmarks swing, and eyes blink. Every moving piece is a single mesh, and nothing is downloaded. The landmark panorama is a compressed theatrical arrangement, not a geographically exact map.
