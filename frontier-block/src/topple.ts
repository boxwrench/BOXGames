/** Which way a building falls: along the street grid, one of ±x or ±z. */
export interface Dir {
  x: number;
  z: number;
}
export const LOT = 10.4;
/** The farthest a building skids while it goes over. */
export const MAX_SLIDE = 5;
/** Falls away from whoever hit it, snapped to the grid so the player can aim it. */
export function fallDir(from: Dir, b: Dir): Dir {
  const dx = b.x - from.x,
    dz = b.z - from.z;
  return Math.abs(dx) >= Math.abs(dz) ? { x: Math.sign(dx) || 1, z: 0 } : { x: 0, z: Math.sign(dz) };
}
/** Index of the lot next door that way (lots are numbered along x, then z), or −1 off the edge of the block. */
export function neighbour(i: number, d: Dir) {
  const x = (i % 4) + d.x,
    z = Math.floor(i / 4) + d.z;
  return x < 0 || x > 3 || z < 0 || z > 3 ? -1 : z * 4 + x;
}
/** How far a falling building must skid to touch the next one, or NaN if it's too short to make it. */
export function slideTo(height: number, half: number, otherHalf: number) {
  const need = LOT - half - otherHalf - height * 0.9;
  return need > MAX_SLIDE ? NaN : Math.max(0, need);
}
/** Taller buildings land harder. */
export const crush = (floors: number) => Math.ceil(floors * 0.6) + 1;
