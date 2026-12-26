import { mulberry32, type Round } from "./rules";
export interface Mission {
  id: string;
  text: string;
  goal: number;
  stat: (r: Round) => number;
}
export const MISSION_REWARD = 750;
export const missionPool: Mission[] = [
  { id: "combo6", text: "Chain a 6-building combo", goal: 6, stat: (r) => r.bestCombo },
  { id: "x5", text: "Hit a ×5 multiplier", goal: 5, stat: (r) => r.bestMultiplier },
  { id: "cars", text: "Flatten 2 buildings with thrown cars", goal: 2, stat: (r) => r.carKills },
  { id: "drones", text: "Swat 3 containment drones", goal: 3, stat: (r) => r.drones },
  { id: "rampage", text: "Go on a RAMPAGE", goal: 1, stat: (r) => r.rampages },
  { id: "wave2", text: "Clear the first block", goal: 2, stat: (r) => r.wave },
  { id: "wave3", text: "Reach block 3", goal: 3, stat: (r) => r.wave },
  { id: "golden", text: "Topple a golden tower", goal: 1, stat: (r) => r.golden },
  { id: "gas", text: "Blow up 2 gas stations", goal: 2, stat: (r) => r.gas },
  { id: "stomp", text: "Demolish 2 buildings with one stomp", goal: 2, stat: (r) => r.bestStomp },
  { id: "domino2", text: "Knock one building over with another", goal: 1, stat: (r) => Math.max(0, r.dominoes - 1) },
  { id: "domino3", text: "Topple a 3-building domino chain", goal: 3, stat: (r) => r.dominoes },
  { id: "sutro", text: "Fell Sutro Tower", goal: 1, stat: (r) => r.bosses },
  { id: "score", text: "Deal 15,000 damage", goal: 15000, stat: (r) => r.score },
  { id: "flat20", text: "Demolish 20 buildings", goal: 20, stat: (r) => r.destroyed },
];
// Missions come from the block seed, so a challenge link hands a friend the same contracts.
export function pickMissions(seed: number, n = 3) {
  const random = mulberry32(seed ^ 0x5bd1e995),
    pool = [...missionPool],
    out: Mission[] = [];
  for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
}
export function completeMissions(r: Round, missions: Mission[], done: Set<string>) {
  const out: Mission[] = [];
  for (const m of missions)
    if (!done.has(m.id) && m.stat(r) >= m.goal) {
      done.add(m.id);
      r.score += MISSION_REWARD;
      out.push(m);
    }
  return out;
}
