import { NO_ACTIONS, type Actions } from "../sim/rider";
const PUMP_KEYS = ["Space", "KeyS"],
  BACK_KEYS = ["ArrowLeft", "KeyA"],
  FRONT_KEYS = ["ArrowRight", "KeyD"],
  CAST_KEYS = ["ShiftLeft", "ShiftRight", "KeyC"],
  GAME_KEYS = [...PUMP_KEYS, ...BACK_KEYS, ...FRONT_KEYS, "ArrowUp", "ArrowDown"];
/**
 * Keyboard: Space pumps/pops, ←/→ flip, ↑ Superman, ↓ Tailwhip, ↑+↓ together No-Hander (both hands off).
 * WASD and J/K/L still work as alternates.
 */
export function keyActions(keys: ReadonlySet<string>): Actions {
  const any = (codes: string[]) => codes.some((c) => keys.has(c)),
    up = keys.has("ArrowUp"),
    down = keys.has("ArrowDown");
  return {
    pump: any(PUMP_KEYS),
    spin: Number(any(FRONT_KEYS)) - Number(any(BACK_KEYS)),
    grab: [(up && !down) || keys.has("KeyJ"), (down && !up) || keys.has("KeyK"), (up && down) || keys.has("KeyL")],
  };
}
interface PadLike {
  buttons: readonly { pressed: boolean }[];
  axes: readonly number[];
}
/** Standard-layout gamepad: A pumps, left stick spins, X/Y/B are the three grabs. */
export function padActions(gp: PadLike | null): Actions | null {
  if (!gp) return null;
  const x = gp.axes[0] ?? 0;
  return {
    pump: !!gp.buttons[0]?.pressed,
    spin: Math.abs(x) < 0.2 ? 0 : x,
    grab: [!!gp.buttons[2]?.pressed, !!gp.buttons[3]?.pressed, !!gp.buttons[1]?.pressed],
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
/** Keyboard, touch (pump pad, flip buttons, grab buttons) and gamepad merged into one Actions per frame. */
export class Input {
  private keys = new Set<string>();
  private pump = new Hold();
  private flips = [new Hold(), new Hold()];
  private grabs = [new Hold(), new Hold(), new Hold()];
  private cast = false;
  private padCast = false;
  constructor(win: Window, pad: HTMLElement, flipButtons: HTMLElement[], grabButtons: HTMLElement[], castButton: HTMLElement) {
    castButton.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.cast = true;
    });
    const wired: [HTMLElement, Hold][] = [[pad, this.pump], ...this.flips.map((h, i): [HTMLElement, Hold] => [flipButtons[i], h]), ...this.grabs.map((h, i): [HTMLElement, Hold] => [grabButtons[i], h])];
    win.addEventListener("keydown", (e) => {
      if (GAME_KEYS.includes(e.code)) e.preventDefault();
      if (CAST_KEYS.includes(e.code) && !e.repeat) this.cast = true;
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
  actions(): Actions {
    const kb = keyActions(this.keys),
      gp = padActions(navigator.getGamepads?.().find((g) => g) ?? null) ?? NO_ACTIONS;
    return {
      pump: this.pump.held || kb.pump || gp.pump,
      spin: kb.spin || flipSpin(this.flips[0].held, this.flips[1].held) || gp.spin,
      grab: [0, 1, 2].map((i) => kb.grab[i] || this.grabs[i].held || gp.grab[i]) as Actions["grab"],
    };
  }
}
