# FRONTIER BLOCK

A procedural San Francisco kaiju game with a dark arcade launcher, locally rendered character portraits, and a miniature Bay panorama. Five AI lab escapees, an endless series of breakable blocks, and a clock you refill by wrecking things. Vite + TypeScript + vanilla three.js; no physics engine or remote asset dependencies. Ubuntu variable typography is bundled locally with its license in `public/fonts/`.

## Run

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite. `npm run build` typechecks and creates the deployable `dist/` bundle. `npm run preview` serves that bundle. `npm test` checks scoring, time extensions, combo expiry, block clears, rage/rampage, drone penalties, missions, seeded randomness, and rank boundaries.

## Controls

- WASD or arrow keys: move relative to the isometric camera.
- Space, Smash, or hold the city canvas: a double-fist slam on whatever is in front of you. The slam also swats drones and knocks their plasma shots back.
- E / Grab: pick up a parked or moving car; press again to throw it at the building or drone most squarely ahead.
- R / Stomp: area attack that also downs nearby drones.
- F / rage bar: when rage is full, go on a RAMPAGE.
- P / Escape: pause or resume.
- Touch: left joystick, right action buttons, tap the rage bar to rampage.
- Music-note button: toggle synthesized sound and music. Audio starts with the first round.

## How a run works

You start with 45 seconds. Every demolition adds time (+3s on block 1, shrinking by 0.5s per block to a floor of 1s). Clearing all sixteen buildings pays 1,000 × block number plus 8 seconds, and a taller block rises in its place. The run ends only when the clock hits zero.

- **Combo:** demolish again within 3.5 seconds to chain. Every two demolitions raises the multiplier, up to ×5. Landed hits stretch a live combo by 0.35s but cannot start one.
- **Rage and RAMPAGE:** hits, demolitions and swatted drones fill the rage bar. A rampage lasts 7 seconds. The monster grows, moves and swings faster, and its stomp recharges instantly. Scores are doubled (up to ×10) and drone fire bounces off.
- **Golden tower:** one per block. It pays triple points and +4 extra seconds.
- **Gas stations:** one on block 1, up to three later. They explode and damage the neighbouring lots, so they can chain.
- **Containment drones:** from 12 seconds into block 1, and more on each later block. They orbit, telegraph with a charging red eye, then fire slow plasma. A hit costs 2 seconds and your combo. Swatting one pays 250 × multiplier and +1.5s, and a shot you knock back kills its drone.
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

The loader checks each chosen model with HEAD first. Missing or failed assets silently retain the complete procedural toy character. Your server should send `.glb` as `model/gltf-binary` or `application/octet-stream` (Vite does). Files must be self-contained binary glTF. Clip names are matched case-insensitively by the substrings `idle`, `run`, and `slash`; missing clips are allowed. Each scene is scaled to the character's configured height, grounded at its minimum Y, and rotated −90° around Y. Export accordingly. Meshes cast shadows; materials use roughness ≥ 0.65 and metalness 0. Collision remains the same height-scaled ellipse for both toy and GLB models.

## Source map

`src/game.ts`: renderer, bloom post-processing, simulation, collision, drones, controls, camera. `src/city.ts`: static streets and scenery (`makeCity`) plus the per-block buildings, golden tower, gas stations and traffic (`makeBlock`). `src/fx.ts`: pooled instanced debris, dust sprites, additive flashes and shockwave rings. `src/drone.ts`: drone and plasma meshes. `src/landmarks.ts`: batched Golden Gate Bridge, Alcatraz, Coit Tower, Ferry Building, Salesforce Tower, and Transamerica skyline. `src/monster.ts`: roster, traits, toy rigs and slam animation, GLB loading. `src/rules.ts`: pure scoring, time, rage and wave rules. `src/missions.ts`: seeded contracts. `src/ui.ts`: menu/HUD/callouts/dialogs, sharing, scorecard export. `src/sound.ts`: WebAudio effects and a procedural beat that layers up with your combo. `src/main.ts`: startup and WebGL fallback. `styles.css`: responsive DOM overlay.

The renderer caps device pixel ratio at 1.65, instances windows/crosswalks, shares box geometry, draws all debris (up to 700 chunks) as one instanced mesh, recycles a fixed pool of dust sprites, flashes and rings,, and disposes rebuilt city resources. Performance depends on hardware and browser; no external model is required.

## Visual identity

Every toy model has a distinct sculpted silhouette and an original emblem inspired by its model identity: Astra’s interlaced orbital knot, Fable’s terracotta sunburst and book torso, Gemini’s twin sparkles, Grok’s angular X visor, and Muse’s iridescent infinity ribbon. Rounded geometry, articulated limbs, procedural studio reflections, and local WebGL portraits require no downloaded assets. The landmark panorama is a compressed theatrical arrangement, not a geographically exact map. Static backdrop geometry is batched by material and does not participate in gameplay collision.
