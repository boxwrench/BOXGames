/** Steps the resolution down, then the shadows, when frames keep coming in slow. Never steps back up mid-game. */
export class Quality {
  shadows = true;
  private slow = 0;
  constructor(public ratio: number) {}
  /** Call with each frame's seconds; true when the settings just changed. */
  frame(dt: number) {
    if (dt > 0.2) return false; // a hidden tab or a loading hitch, not a slow device
    this.slow = Math.max(0, this.slow + (dt > 1 / 42 ? dt : -dt * 1.5));
    if (this.slow < 1.5) return false;
    this.slow = 0;
    if (this.ratio > 0.8) this.ratio = Math.max(0.75, this.ratio * 0.8);
    else if (this.shadows) this.shadows = false;
    else return false;
    return true;
  }
}
