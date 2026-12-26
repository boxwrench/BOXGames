import { test } from "node:test";
import assert from "node:assert/strict";
import { Hold, flipSpin, keyActions, padActions } from "./input";
const pad = (pressed: number[], x = 0) => ({ buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })), axes: [x, 0] });
test("standard gamepad: A pumps, left stick spins, X/Y/B trick", () => {
  assert.deepEqual(padActions(pad([0], -0.8)), { pump: true, spin: -0.8, hold: false });
  for (const b of [1, 2, 3]) assert.deepEqual(padActions(pad([b])), { pump: false, spin: 0, hold: true });
  assert.equal(padActions(pad([], 0.15))?.spin, 0, "dead zone");
  assert.equal(padActions(null), null);
});
test("flip buttons give full spin at once, and both cancel out", () => {
  assert.equal(flipSpin(false, false), 0);
  assert.equal(flipSpin(true, false), -1);
  assert.equal(flipSpin(false, true), 1);
  assert.equal(flipSpin(true, true), 0);
});
test("a spent button stays off until it's lifted and pressed again", () => {
  const b = new Hold();
  b.press(1);
  b.press(2);
  b.lift(1);
  assert.equal(b.held, true, "second finger still holds it");
  b.spend();
  assert.equal(b.held, false);
  b.lift(2);
  b.press(3);
  assert.equal(b.held, true);
});
const keys = (...codes: string[]) => keyActions(new Set(codes));
test("keyboard: Space pumps, arrows flip, up or down does tricks", () => {
  assert.deepEqual(keys("Space"), { pump: true, spin: 0, hold: false });
  assert.equal(keys("ArrowLeft").spin, -1);
  assert.equal(keys("ArrowRight").spin, 1);
  assert.ok(keys("ArrowUp").hold && keys("ArrowDown").hold);
  assert.equal(keys("ArrowDown").pump, false, "down arrow no longer pumps");
});
test("keyboard: letter keys still work as alternates", () => {
  assert.equal(keys("KeyS").pump, true);
  assert.equal(keys("KeyA").spin, -1);
  for (const k of ["KeyJ", "KeyK", "KeyL", "KeyW"]) assert.ok(keys(k).hold);
});
