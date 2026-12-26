export type State = "ready" | "playing" | "paused" | "ended";
export type Kind = "normal" | "golden" | "gas";
export const START_SECONDS = 45,
  COMBO_WINDOW = 3.5,
  BLOCK_SIZE = 16,
  RAGE_MAX = 100,
  RAMPAGE_SECONDS = 7,
  HURT_SECONDS = 2,
  WAVE_SECONDS = 8;
export interface Round {
  state: State;
  seconds: number;
  elapsed: number;
  score: number;
  combo: number;
  bestCombo: number;
  comboTime: number;
  destroyed: number;
  waveDestroyed: number;
  wave: number;
  rage: number;
  rampage: number;
  rampages: number;
  drones: number;
  carKills: number;
  bestStomp: number;
  golden: number;
  gas: number;
  bestMultiplier: number;
  /** Longest run of buildings knocking each other over. */
  dominoes: number;
  bosses: number;
}
export const createRound = (): Round => ({
  state: "ready",
  seconds: START_SECONDS,
  elapsed: 0,
  score: 0,
  combo: 0,
  bestCombo: 0,
  comboTime: 0,
  destroyed: 0,
  waveDestroyed: 0,
  wave: 1,
  rage: 0,
  rampage: 0,
  rampages: 0,
  drones: 0,
  carKills: 0,
  bestStomp: 0,
  golden: 0,
  gas: 0,
  bestMultiplier: 1,
  dominoes: 0,
  bosses: 0,
});
export const comboMultiplier = (r: Round) => Math.min(5, 1 + Math.floor(r.combo / 2));
// Rampage doubles whatever the combo has earned, so the ceiling is ×10.
export const multiplier = (r: Round) => comboMultiplier(r) * (r.rampage > 0 ? 2 : 1);
export function tick(r: Round, dt: number) {
  if (r.state !== "playing") return;
  r.seconds = Math.max(0, r.seconds - dt);
  r.elapsed += dt;
  r.comboTime = Math.max(0, r.comboTime - dt);
  r.rampage = Math.max(0, r.rampage - dt);
  if (!r.comboTime) r.combo = 0;
  if (!r.seconds) r.state = "ended";
}
// Every landed hit nudges a live combo, so steady pounding keeps it warm but only demolitions refill it.
export function damageScore(r: Round) {
  const n = 20 * multiplier(r);
  r.score += n;
  if (r.combo > 0) r.comboTime = Math.min(COMBO_WINDOW, r.comboTime + 0.35);
  return n;
}
// Each demolition buys time; later blocks are stingier.
export const extendFor = (wave: number) => Math.max(0.4, 3 - 0.5 * (wave - 1));
/** …and so are cleared blocks and drones, so every run ends sooner or later. */
export const clearSeconds = (wave: number) => Math.max(2, WAVE_SECONDS + 1 - wave);
export const droneSeconds = (wave: number) => Math.max(0.3, 1.5 - 0.3 * (wave - 1));
export function demolish(r: Round, height: number, kind: Kind = "normal") {
  r.combo++;
  r.destroyed++;
  r.waveDestroyed++;
  r.comboTime = COMBO_WINDOW;
  r.bestCombo = Math.max(r.bestCombo, r.combo);
  r.bestMultiplier = Math.max(r.bestMultiplier, multiplier(r));
  const points = Math.round(180 + height * 50) * multiplier(r) * (kind === "golden" ? 3 : 1);
  const extend = extendFor(r.wave) + (kind === "golden" ? Math.max(1, 4.5 - r.wave / 2) : 0);
  r.score += points;
  r.seconds += extend;
  if (kind === "golden") r.golden++;
  if (kind === "gas") r.gas++;
  return { points, extend, cleared: r.waveDestroyed === BLOCK_SIZE };
}
export function clearWave(r: Round) {
  const bonus = 1000 * r.wave;
  r.score += bonus;
  r.seconds += clearSeconds(r.wave);
  r.wave++;
  r.waveDestroyed = 0;
  return bonus;
}
export function addRage(r: Round, n: number) {
  if (r.rampage > 0) return;
  r.rage = Math.min(RAGE_MAX, r.rage + n);
}
export function startRampage(r: Round) {
  if (r.state !== "playing" || r.rage < RAGE_MAX || r.rampage > 0) return false;
  r.rage = 0;
  r.rampage = RAMPAGE_SECONDS;
  r.rampages++;
  r.bestMultiplier = Math.max(r.bestMultiplier, multiplier(r));
  return true;
}
export function droneScore(r: Round) {
  const n = 250 * multiplier(r);
  r.score += n;
  r.seconds += droneSeconds(r.wave);
  r.drones++;
  if (r.combo > 0) r.comboTime = COMBO_WINDOW;
  return n;
}
/** A falling building took out another: each link in the chain pays more than the last. */
export function dominoScore(r: Round, chain: number) {
  const n = 300 * (chain - 1) * multiplier(r);
  r.dominoes = Math.max(r.dominoes, chain);
  r.score += n;
  return n;
}
export const BOSS_SECONDS = 12;
/** Sutro Tower walks into every second block, tougher each time; 0 means no visit. */
export const bossHealth = (wave: number) => (wave % 2 ? 0 : 16 + 4 * wave);
export function bossScore(r: Round) {
  const n = 3000 * multiplier(r);
  r.score += n;
  r.seconds += BOSS_SECONDS;
  r.bosses++;
  if (r.combo > 0) r.comboTime = COMBO_WINDOW;
  return n;
}
// Rampaging monsters shrug off drone fire.
export function hurt(r: Round, seconds = HURT_SECONDS) {
  if (r.rampage > 0 || r.state !== "playing") return false;
  r.seconds = Math.max(0, r.seconds - seconds);
  r.combo = 0;
  r.comboTime = 0;
  return true;
}
export const rank = (n: number) =>
  n >= 48
    ? "EXTINCTION-LEVEL MODEL"
    : n >= 32
      ? "CITY-LEVEL EVENT"
      : n >= 16
        ? "BLOCKBUSTER"
        : n >= 9
          ? "CERTIFIED MENACE"
          : n >= 3
            ? "NEIGHBORHOOD NUISANCE"
            : "MINOR INCONVENIENCE";
export function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function storage(key: string, value?: string) {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
