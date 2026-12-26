import * as T from "three";
import type { Building } from "./city";
import type { Game } from "./game";
/** What each monster's smash also does while it is rampaging. */
export const POWERS: Record<string, { name: string; fire: (g: Game) => void }> = {
  astra: { name: "ORBITAL STRIKE", fire: (g) => nearest(g, 18, 2).forEach((b) => (g.fx.beam(top(b).setY(60), base(b), "#7fe8ff", 0.9), g.strike(b, 3))) },
  fable: {
    name: "PLOT TWIST",
    fire: (g) => {
      // A fan of sunbeams: everything in front, near and wide.
      const p = g.monster.root.position,
        f = g.forward();
      for (let i = -2; i <= 2; i++) {
        const a = Math.atan2(f.x, f.z) + i * 0.26;
        g.fx.beam(chest(g), new T.Vector3(p.x + Math.sin(a) * 13, p.y + 1, p.z + Math.cos(a) * 13), "#ffb04a", 0.4);
      }
      ahead(g, 13.5, 0.66).forEach((b) => g.strike(b, 2));
    },
  },
  gemini: { name: "SEEING DOUBLE", fire: (g) => nearest(g, 15, 2).forEach((b, i) => (g.fx.beam(chest(g), top(b), i ? "#c08aff" : "#5fb4ff", 0.55), g.strike(b, 3))) },
  grok: {
    name: "HOT TAKE",
    fire: (g) => {
      // One long line that goes through everything.
      const p = g.monster.root.position,
        f = g.forward();
      g.fx.beam(chest(g), new T.Vector3(p.x + f.x * 24, p.y + 1.4, p.z + f.z * 24), "#ff4a2a", 0.8);
      ahead(g, 24, 0.94).forEach((b) => g.strike(b, 3));
    },
  },
  muse: {
    name: "REIMAGINE",
    fire: (g) => {
      const p = g.monster.root.position;
      ["#ff7bc1", "#7de2d1", "#ffe07a"].forEach((c, i) => g.fx.ring(p.x, p.z, 7 + i * 1.6, c, 0.5 + i * 0.12));
      g.fx.confetti(chest(g), 26);
      g.block.buildings.filter((b) => b.health > 0 && Math.hypot(b.x - p.x, b.z - p.z) < 9.5).forEach((b) => g.strike(b, 2));
    },
  },
};
const chest = (g: Game) => g.monster.root.position.clone().add(new T.Vector3(0, g.monster.model.height * 0.75 * g.scaleNow, 0));
const top = (b: Building) => new T.Vector3(b.x, b.baseY + b.height * 0.7, b.z);
const base = (b: Building) => new T.Vector3(b.x, b.baseY, b.z);
const nearest = (g: Game, range: number, n: number) => {
  const p = g.monster.root.position,
    d = (b: Building) => Math.hypot(b.x - p.x, b.z - p.z);
  return g.block.buildings.filter((b) => b.health > 0 && d(b) < range).sort((a, b) => d(a) - d(b)).slice(0, n);
};
/** Standing buildings within `range` whose direction lines up with where the monster faces (1 = dead ahead). */
const ahead = (g: Game, range: number, facing: number) => {
  const p = g.monster.root.position,
    f = g.forward();
  return g.block.buildings.filter((b) => {
    const d = Math.hypot(b.x - p.x, b.z - p.z) || 1;
    return b.health > 0 && d < range && ((b.x - p.x) * f.x + (b.z - p.z) * f.z) / d > facing;
  });
};
