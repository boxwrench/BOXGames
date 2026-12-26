# Frontier Block upgrade

**Why:** the monsters and the jokes land, but the city looks washed out, buildings sink politely into the ground,
every block plays the same, and on a phone the panels cover the action.

**Goals:** destruction you can aim, a reason to reach the next block, strong colour, and a phone-first layout.
**Not now:** new monsters, online scores, a story.

- **Dominoes.** A demolished building topples away from whoever hit it. If it reaches the next lot it damages that
  building, and a kill there topples on in the same direction. Softening a row first makes long chains possible.
  An arrow on the ground shows where the target will fall. Rules live in `src/topple.ts`, free of three.js.
- **Districts.** Each block is a neighbourhood with its own buildings, colours and time of day (`src/districts.ts`,
  `src/atmosphere.ts`).
- **Sutro Tower.** On every second block it walks into town. It stamps on a marked circle. Fists, stomps, thrown cars
  and, best of all, falling buildings bring it down (`src/boss.ts`).
- **Signature powers.** While rampaging, every smash also fires the monster's own attack (`src/powers.ts`).
- **People.** Tiny locals run, get bounced, get up and keep running. Nobody is hurt (`src/people.ts`).
- **Speed.** Models are baked into one mesh per storey, car or street layer (`src/kit.ts`), and the resolution drops
  by itself on slow devices (`src/quality.ts`).

## Surfaces (second pass)

The first pass still read as plain coloured boxes. Every baked part now says what it is made of, and one shared shader draws that surface: brick courses, clapboard, blinds and curtains behind sky-reflecting glass, cracked asphalt, paving, shingles, leaves. It needs no texture downloads and no extra draw calls. Damage is an input to the same shader, so walls crack and windows break as a building weakens. Buildings, streets, cars, the skyline and the bay were remodelled to match. Shadows redraw every second frame to pay for part of it.
