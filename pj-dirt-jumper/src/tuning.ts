// Every gameplay number lives here so feel can be tuned in one place (spec §5).
const deg = Math.PI / 180;
export const T = {
  simHz: 120,
  gravity: 20, // m/s² on the ground, arcade-heavy
  airGravity: 9, // lighter in the air: long hang time without moon-high apexes (M2 deviation 2)
  rollingResistance: 0.6,
  drag: 0.004,
  pumpGain: 16,
  pumpStroke: 0.6, // s of push in one press; let go to get it back
  pumpRecover: 1.5, // s of push regained per second of not pressing
  pumpTire: 1.2, // m/s² lost by holding on after the push has run out
  pumpGood: 1.2, // m/s one press must add to count as well timed
  pumpPush: 0.6, // share of rolling losses that pumping cancels, even on the flat: helps, never keeps PJ going alone
  curvatureFactor: 1,
  maxSpeed: 22, // m/s that pumping and landing bonuses can reach (Flow never changes speed)
  hardSpeed: 32, // m/s gravity can carry PJ to on descents
  startSpeed: 8,
  stallSpeed: 2,
  stallSeconds: 3,
  preloadSeconds: 0.35,
  // Pop and takeoff (spec §5.3)
  lipFace: 8, // m before a lip where holding pump only loads the pop (long enough to fully load at max speed)
  popWindow: 0.3, // s before the lip in which letting go pops
  perfectPopWindow: 0.1, // s before the lip for a perfect pop
  latePop: 0.12, // s after leaving the lip in which letting go still pops (normal strength)
  popBoost: 3,
  autoPop: 2, // m/s of lift every lip gives even without a manual pop (easy air)
  perfectPopBonus: 1.2,
  minLaunchSpeed: 3,
  // Air (spec §5.4)
  diveAfter: 0.25, // s after takeoff before holding pump dives, so late pops still work
  diveGravity: 1.6,
  diveSpin: 0.25, // more spin input than this is a flip, not a dive (Space can be held while flipping)
  spinRate: 420 * deg,
  spinResponse: 8,
  assistRate: 2.25, // rad/s the bike eases toward its flight path with no spin input
  flipTolerance: 20 * deg,
  trickBlend: 0.12, // s for a trick to come in or go away
  trickTap: 0.3, // s one tap shows a trick for; holding keeps it going
  trickGap: 0.22, // s before the next tap can replace it, so each one gets seen
  trickStop: 0.5, // s before touchdown when the button says to stop: the last tap that still gets put away in time
  trickMin: 0.2, // s on show before it counts
  // Landing (spec §5.5)
  landPerfect: 12 * deg,
  landButtery: 22 * deg,
  landClean: 30 * deg,
  landSketchy: 50 * deg,
  downslope: -3 * deg,
  upslope: 3 * deg,
  huckImpact: 18,
  landSpeed: { perfect: 3, buttery: 1.5, clean: 0, sketchy: -3 },
  trickSpeed: 1.5, // m/s kick for landing any trick (on top of the grade's)
  wobbleSeconds: 0.5,
  // Track design
  botPopAt: 0.2, // s before the lip the reference bot lets go (a good, not perfect, pop)
  rampClear: 0.9, // m the landing ramp starts under the flight path, closing to 0 at the sweet spot
  rampCross: 0.08, // m of that closing done linearly, so the arc crosses the ramp rather than grazing it
  rampMin: 4, // m of landing ramp from the deck edge to the sweet spot…
  rampShare: 0.15, // …or this share of the lip-to-deck distance, whichever is longer
  rampOver: 0.45, // the landing ramp runs this fraction of the jump length past the sweet spot
  steer: 0.3, // lip magnetism: slow takeoffs may be helped along by up to this fraction
  steerDeep: 0.2, // …fading to this much help by steerDeepAt, so deep gaps need real speed
  steerDeepAt: 3000,
  steerSlow: 0.6, // …and fast ones held back by up to this, so speed can never overshoot the ramp
  // High lines: one-way decks above the run-out, reached with any real pop
  deckFrom: 400, // m before the first one
  deckChance: 0.7,
  deckSpeed: 11, // m/s needed at the lip
  deckKick: 9, // m/s of extra lift a popped jump may get to reach one
  deckPoints: 1000,
  rampOverMax: 3, // m of extra ramp at most, so landings don't turn into long speed-giving descents
  climbBack: 0.6, // share of a landing's drop the run-out climbs back (1 = level trail, 0 = pure descent)
  // Scoring and Flow (spec §5.6–5.7)
  flowMax: 5,
  flowScore: 0.5, // score multiplier per Flow level
  flowDecay: 4, // s grounded without landing a trick before Flow drops a level
  trickPoints: [35, 60, 90], // one tap, by how weird the trick is
  milkPerTenth: 45, // holding on past a tap: per 0.1 s…
  milkGrowth: 0.8, // …and growing by this share for each second held
  bigAir: 6000, // one air's worth at current multipliers that earns big headlines…
  hugeAir: 30_000, // …and huge ones
  hugeLine: 60_000, // a banked line that gets the airhorn
  // Trick lines
  lineCarry: 1.2, // s of plain riding before a line banks
  stale: [1, 0.6, 0.3, 0.1], // what the 1st, 2nd, 3rd, later uses of a trick in one line pay
  // Wheelies: hold back (or forward, for the nose) and feather it
  wheelieSpin: 0.5, // spin input that tips the bike up while riding
  wheelieUp: 1.1, // tilt gained per second while held…
  wheelieDown: 1.1, // …and lost per second while not
  wheelieTip: 1.2, // how much the balance runs away from the middle
  wheelieAngle: 55 * deg, // bike angle at the point of looping out
  wheelieMin: 0.4, // s before it counts as a trick
  wheeliePointsPerTenth: 40,
  perfectPopPoints: 150,
  catchWindow: 0.15, // s either side of the apex to release a No-Hander for Catch-and-Release
  slowmoAir: 1.2,
  // Snags: the first mistake costs Flow, another within the window ends the run
  snagWindow: [10, 25],
  snagFull: 2500, // m by which the window has grown to its longest
  snagSpeed: 10, // m/s PJ remounts at, or…
  snagPace: 1, // …this multiple of the speed the trail was designed for there, whichever is faster
  // The cast: a bar of Flow buys (the first of a run is free) a slingshot into a second air
  castFrom: 140, // m before the first target
  castChance: 0.6, // of a jump having one
  castFlow: 1,
  castWait: 1.2, // s an early press waits for something to come in reach
  castAhead: 45, // m within which there's something worth waiting for
  castReach: 12, // m ahead of PJ a target can be hooked…
  castBehind: 5, // …and m after passing it
  castPoints: 400,
  slingReach: 150, // m, the farthest landing a throw will aim for
  slingTime: 1.7, // s of air a throw must give…
  slingPace: 1.08, // times the trail's design speed that PJ rides away from a throw at, at most
  slingLift: 4, // …and m/s of lift, so it always feels like up
  // Playable omens
  reelHeight: 45, // m above the landing the giant hook lets go
  reelAhead: 14, // m it carries PJ forward at least
  reelSeconds: 1.5,
  reelGravity: 0.4, // PJ floats down from up there
  reelSpeed: 40, // m/s forward at most
  reelPoints: 2500,
  troutLength: 90,
  troutSpeed: 17, // m/s the trout carries PJ at, however slowly they arrive
  troutPoints: 2000,
  lakeGravity: 0.6, // slow, floaty air while the sky is a lake
  // Deep water (going further pays; docs/specs/2026-09-23-deep-water-omens.md)
  milestoneBonus: 500,
  depthMultStep: 0.1,
  depthMultMax: 2,
  catchPoints: 250, // per fish caught during fish rain
  dadPoints: 300, // each time Dad Bluegill drops back in with advice
  // Pikeminnow Rocket: big airs sometimes get towed through the slipstream
  rocketAir: 1.5, // s of predicted air before the rocket might show
  rocketChance: 0.35,
  rocketCooldown: 40, // s between rides
  rocketMeters: 160, // at least this far down the trail
  rocketDropPast: 2, // m past the landing's sweet spot where PJ touches down
  rocketPoints: 2500,
  wadeScore: 1_000_000, // personal bests of at least this much end with a word from Jeremy Wade
} as const;
