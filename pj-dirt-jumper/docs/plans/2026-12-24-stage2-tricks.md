# Trick Lines Stage 2 (Tricks and the Line) Implementation Plan

> **For agentic workers:** use superpowers:executing-plans, task by task.

**Goal:** Nine grabs, two wheelies, and one combo line that only variety makes big.
**Spec:** `docs/specs/2026-12-24-trick-lines-design.md`, sections "Phone first", 2, 3 and 6.
**Constraints:** as stage 1. Stage 1's robot tests must stay green.

## Decisions

- Grab id = button + 3 × variant (0 alone, 1 back, 2 forward), fixed when the button goes down. `id % 3` is its family.
- Wheelie: `|spin| > wheelieSpin` while riding tips the bike up; `tilt` 0…1 rises while held, falls when released.
  1 = looped out (wobble, line banks, that wheelie pays nothing). Touch drag resets on takeoff and landing, so a flip's
  thumb never starts a wheelie by itself.
- `score/line.ts` (pure): `add(id, label, base)`, `keep()`, `tick(dt, sustained)`, `bank()`, `halve()`, `lose()`.
  Repeats pay 100/60/30/10 %; only the first raises the multiplier. 1.2 s of plain riding banks it.
- Flow, depth and omens multiply at the bank. A final crash loses the unbanked line.
- New best-score slot `pj-best-2`; the old one shows as "Old-school best".

## Review focus

- Changing grab mid-air without letting go; switching direction mid-grab must not change the trick.
- Wheelie carried off a lip still pays; looping out isn't a crash.
- Line survives a rocket ride and is lost on a snag; restart clears it.
- Long lines fit a 320 px screen. Omen titles and the frayed line stay readable.

## Tasks

1. Sim: grab ids, wheelies (`sim/rider.ts`, tests in `air.test.ts`, `rider.test.ts`)
2. Line and scoring, names (`score/`, `lines.ts`)
3. Poses, wheelie lean, bars that turn, the bluegill (`render/riderView.ts`)
4. HUD line, live grab labels, results (`ui/hud.ts`, `game.ts`, `styles.css`)
5. Robots: varied beats one-trick 3:1; reset the Jeremy Wade score; phone checks
