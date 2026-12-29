import { NO_ACTIONS, type Actions } from "../sim/rider";
const PUMP_KEYS = ["Space", "KeyS"],
  BACK_KEYS = ["ArrowLeft", "KeyA"],
  FRONT_KEYS = ["ArrowRight", "KeyD"],
  TRICK_KEYS = ["ArrowUp", "ArrowDown", "KeyW", "KeyJ", "KeyK", "KeyL"],
  CAST_KEYS = ["ShiftLeft", "ShiftRight", "KeyC", "KeyE"],
  GAME_KEYS = [...PUMP_KEYS, ...BACK_KEYS, ...FRONT_KEYS, ...TRICK_KEYS];
/**
 * Keyboard: Space pumps/pops, ←/→ flip, ↑ or ↓ does tricks. WASD and J/K/L work too. Fresh taps are counted by Input.
 */
export function keyActions(keys: ReadonlySet<string>): Held {
  const any = (codes: string[]) => codes.some((c) => keys.has(c));
  return {
    pump: any(PUMP_KEYS),
    spin: Number(any(FRONT_KEYS)) - Number(any(BACK_KEYS)),
    hold: any(TRICK_KEYS),
  };
}
/** Buttons held down right now. */
type Held = Omit<Actions, "tap">;
interface PadLike {
  buttons: readonly { pressed: boolean }[];
  axes: readonly number[];
}
/** Standard-layout gamepad: A pumps, left stick spins, X, Y or B does tricks. */
export function padActions(gp: PadLike | null): Held | null {
  if (!gp) return null;
  const x = gp.axes[0] ?? 0;
  return {
    pump: !!gp.buttons[0]?.pressed,
    spin: Math.abs(x) < 0.2 ? 0 : x,
    hold: [1, 2, 3].some((b) => gp.buttons[b]?.pressed),
  };
}
/** One on-screen button. It can be held by several fingers, and spent so that a held press stops counting until it's lifted. */
export class Hold {
  private pointers = new Set<number>();
  get held() {
    return this.pointers.size > 0;
  }
  press(id: number) {
    this.pointers.add(id);
  }
  lift(id: number) {
    this.pointers.delete(id);
  }
  spend() {
    this.pointers.clear();
  }
}
/** Two flip buttons → spin; back is negative, and both at once cancel out. */
export const flipSpin = (back: boolean, front: boolean) => Number(front) - Number(back);
/** Keyboard, touch (pump pad, flip buttons, trick button) and gamepad merged into one Actions per frame. */
export class Input {
  private keys = new Set<string>();
  private pump = new Hold();
  private flips = [new Hold(), new Hold()];
  private trick = new Hold();
  /** Trick presses not yet handed to the sim: fast mashing can fit several between two frames. */
  private taps = 0;
  private padTrick = false;
  private cast = false;
  private padCast = false;
  constructor(win: Window, pad: HTMLElement, flipButtons: HTMLElement[], trickButton: HTMLElement, castButton: HTMLElement) {
    castButton.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.cast = true;
    });
    const wired: [HTMLElement, Hold][] = [[pad, this.pump], ...this.flips.map((h, i): [HTMLElement, Hold] => [flipButtons[i], h]), [trickButton, this.trick]];
    win.addEventListener("keydown", (e) => {
      if (GAME_KEYS.includes(e.code)) e.preventDefault();
      // Some keyboards and remote desktops only name Shift in `key`.
      if ((CAST_KEYS.includes(e.code) || e.key === "Shift") && !e.repeat) this.cast = true;
      if (TRICK_KEYS.includes(e.code) && !e.repeat) this.taps++;
      this.keys.add(e.code);
    });
    win.addEventListener("keyup", (e) => this.keys.delete(e.code));
    win.addEventListener("blur", () => {
      this.keys.clear();
      for (const [el, hold] of wired) {
        hold.spend();
        el.classList.remove("down");
      }
    });
    for (const [el, hold] of wired) {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (hold === this.trick) this.taps++;
        hold.press(e.pointerId);
        el.setPointerCapture(e.pointerId);
        el.classList.add("down");
      });
      const up = (e: PointerEvent) => {
        hold.lift(e.pointerId);
        if (!hold.held) el.classList.remove("down");
      };
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(type, up);
    }
  }
  /** True once per press of the cast button, Shift, C or a gamepad's right bumper. */
  takeCast() {
    const rb = !!navigator.getGamepads?.().find((g) => g)?.buttons[5]?.pressed,
      pressed = this.cast || (rb && !this.padCast);
    this.padCast = rb;
    this.cast = false;
    return pressed;
  }
  /** Call on landing and when a wheelie ends: a flip button still held from before must be pressed again. */
  spendFlips() {
    this.flips.forEach((f) => f.spend());
  }
  /** Forgets presses made where they meant nothing (on the ground, on the title). */
  dropTaps() {
    this.taps = 0;
  }
  /** What the player is doing now. Each trick press is handed out once. */
  actions(): Actions {
    const kb = keyActions(this.keys),
      gp = padActions(navigator.getGamepads?.().find((g) => g) ?? null) ?? NO_ACTIONS;
    if (gp.hold && !this.padTrick) this.taps++;
    this.padTrick = gp.hold;
    const tap = this.taps > 0;
    // One press can wait behind the current one; a longer queue would keep going after the thumb has stopped.
    this.taps = Math.min(1, Math.max(0, this.taps - 1));
    return {
      pump: this.pump.held || kb.pump || gp.pump,
      spin: kb.spin || flipSpin(this.flips[0].held, this.flips[1].held) || gp.spin,
      tap,
      hold: kb.hold || this.trick.held || gp.hold,
    };
  }
}
