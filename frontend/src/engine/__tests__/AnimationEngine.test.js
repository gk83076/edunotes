import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnimationEngine } from '../AnimationEngine.js';

describe('AnimationEngine', () => {
  let nowMs = 0;
  let rafCallbacks = [];

  beforeEach(() => {
    nowMs = 0;
    rafCallbacks = [];
    vi.stubGlobal('requestAnimationFrame', (cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('scales elapsed timeline cleanly across 0.5x and 2.0x playback speeds', () => {
    const ticks = [];
    const onComplete = vi.fn();
    const engine = new AnimationEngine({
      onTick: (t) => ticks.push(t),
      onComplete,
    });

    engine.configure({ totalDurationMs: 1000, playbackRate: 0.5 });
    engine.start();

    // Advance 100ms frame twice at 0.5x -> +50ms per step
    nowMs = 100;
    rafCallbacks.shift()(nowMs);
    expect(engine.currentTimeMs).toBe(50);

    // Switch to 2.0x speed
    engine.configure({ playbackRate: 2.0 });
    nowMs = 200;
    rafCallbacks.shift()(nowMs);
    expect(engine.currentTimeMs).toBe(250);

    // Pause keeps position intact
    engine.pause();
    expect(engine.running).toBe(false);
    expect(engine.currentTimeMs).toBe(250);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('clamps large frame jumps (tab switching) and synchronizes to external clock reader', () => {
    let extClock = null;
    const onComplete = vi.fn();
    const engine = new AnimationEngine({
      onComplete,
    });

    engine.configure({
      totalDurationMs: 1000,
      playbackRate: 1,
      externalClockReader: () => extClock,
    });
    engine.start();

    // Large 5000ms wall-clock jump clamps to 100ms max internal delta
    nowMs = 5000;
    rafCallbacks.shift()(nowMs);
    expect(engine.currentTimeMs).toBe(100);

    // External audio clock overrides internal integration cleanly
    extClock = 720;
    nowMs = 5050;
    rafCallbacks.shift()(nowMs);
    expect(engine.currentTimeMs).toBe(720);

    // Completing stops the engine and fires onComplete
    extClock = 1050;
    nowMs = 5100;
    rafCallbacks.shift()(nowMs);
    expect(engine.currentTimeMs).toBe(1000);
    expect(engine.running).toBe(false);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
