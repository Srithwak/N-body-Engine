/**
 * HUD: Updates the on-screen stats display.
 */
export class HUD {
  constructor() {
    this.fpsEl = document.getElementById('hud-fps');
    this.bodiesEl = document.getElementById('hud-bodies');
    this.timeEl = document.getElementById('hud-time');

    // FPS tracking
    this._frames = 0;
    this._lastFpsUpdate = performance.now();
    this._fps = 60;
  }

  /**
   * Call every frame.
   */
  update(bodyCount, elapsedTime) {
    // FPS calculation (update every 500ms)
    this._frames++;
    const now = performance.now();
    const elapsed = now - this._lastFpsUpdate;
    if (elapsed >= 500) {
      this._fps = Math.round(this._frames * 1000 / elapsed);
      this._lastFpsUpdate = now;
      this._frames = 0;
      this.fpsEl.textContent = `${this._fps} FPS`;

      // Color code FPS
      if (this._fps >= 50) this.fpsEl.style.color = 'var(--success)';
      else if (this._fps >= 25) this.fpsEl.style.color = 'var(--warning)';
      else this.fpsEl.style.color = 'var(--danger)';
    }

    this.bodiesEl.textContent = `Bodies: ${bodyCount}`;
    this.timeEl.textContent = `T: ${elapsedTime.toFixed(4)} yr`;
  }
}
