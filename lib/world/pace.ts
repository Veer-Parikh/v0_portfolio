/** The most and the fewest pixels worth drawing for each of the page's. */
const FINEST = 1.75
const COARSEST = 0.7

/** How sharply to draw. When frames run long, it is better to draw fewer pixels than to drop frames. */
export class Pace {
  /** Share of the screen's own sharpness that this computer can keep up with. */
  private share = 1
  private late = 0
  private counted = 0

  /** Pixels to draw for each of the page's, on a screen that has `ratio` of them. */
  density(ratio: number) {
    return Math.max(Math.min(ratio, COARSEST), Math.min(ratio, FINEST) * this.share)
  }
  /** Note how long a frame took. Returns whether the density has changed. */
  frame(ms: number, ratio: number) {
    // Any longer and the page was out of sight, or the computer busy with something else.
    if (ms > 100) return false
    this.counted++
    if (ms > 21) this.late++
    if (this.counted < 50) return false
    const behind = this.late > 20 && this.density(ratio) > COARSEST
    if (behind) this.share *= 0.82
    this.counted = this.late = 0
    return behind
  }
}
