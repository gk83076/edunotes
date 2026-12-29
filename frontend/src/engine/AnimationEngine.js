/**
 * Reusable requestAnimationFrame animation loop supporting pause, resume, speed scaling,
 * and external clock synchronization (e.g., HTML5 Audio currentTime).
 * Keeps callback references intact across pause/reset so React StrictMode remounts work safely.
 */
export class AnimationEngine {
  constructor({ onTick, onComplete } = {}) {
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.rafId = null;
    this.lastFrameTime = null;
    this.running = false;
    this.currentTimeMs = 0;
    this.totalDurationMs = 0;
    this.playbackRate = 1;
    this.externalClockReader = null;
  }

  configure({ totalDurationMs, playbackRate, externalClockReader, onTick, onComplete }) {
    if (totalDurationMs !== undefined) this.totalDurationMs = totalDurationMs;
    if (playbackRate !== undefined) this.playbackRate = playbackRate;
    if (externalClockReader !== undefined) {
      this.externalClockReader = externalClockReader;
    }
    if (onTick !== undefined) this.onTick = onTick;
    if (onComplete !== undefined) this.onComplete = onComplete;
  }

  setTime(ms) {
    this.currentTimeMs = Math.max(0, Math.min(ms, this.totalDurationMs || Infinity));
    this.onTick?.(this.currentTimeMs);
  }

  start() {
    if (this.running) return;
    if (this.totalDurationMs > 0 && this.currentTimeMs >= this.totalDurationMs) {
      this.currentTimeMs = 0;
    }
    this.running = true;
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this._frame);
  }

  pause() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastFrameTime = null;
  }

  destroy() {
    this.pause();
  }

  _frame = (now) => {
    if (!this.running) return;

    const deltaMs = this.lastFrameTime !== null ? now - this.lastFrameTime : 0;
    this.lastFrameTime = now;

    // Clamp huge deltas (e.g., when switching browser tabs) to avoid jumping too far
    const safeDelta = Math.min(Math.max(0, deltaMs), 100);

    const externalTime = this.externalClockReader?.();
    if (typeof externalTime === 'number' && !Number.isNaN(externalTime)) {
      this.currentTimeMs = externalTime;
    } else {
      this.currentTimeMs += safeDelta * this.playbackRate;
    }

    if (this.totalDurationMs > 0 && this.currentTimeMs >= this.totalDurationMs) {
      this.currentTimeMs = this.totalDurationMs;
      this.onTick?.(this.currentTimeMs);
      this.pause();
      this.onComplete?.();
      return;
    }

    this.onTick?.(this.currentTimeMs);
    this.rafId = requestAnimationFrame(this._frame);
  };
}
