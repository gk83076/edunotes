import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { AWAY_PAUSE_DELAY_MS, NotebookEngine } from '../NotebookEngine.js';

describe('NotebookEngine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('does not pause when scrolling within the same active page', () => {
    const onManualScrollPause = vi.fn();
    const engine = new NotebookEngine({ onManualScrollPause });

    vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 800 });
    engine.registerPageRef(0, {
      getBoundingClientRect: () => ({ left: 40, right: 1200, top: 60, bottom: 760 }),
    });
    engine.registerPageRef(1, {
      getBoundingClientRect: () => ({ left: 1300, right: 2460, top: 60, bottom: 760 }),
    });
    engine.setActivePageIndex(0);

    engine.handleViewportScroll(true);
    vi.advanceTimersByTime(AWAY_PAUSE_DELAY_MS + 1000);
    expect(onManualScrollPause).not.toHaveBeenCalled();

    engine.destroy();
  });

  it('pauses only after staying on a different page for 3 seconds, and cancels if user returns early', () => {
    const onManualScrollPause = vi.fn();
    const engine = new NotebookEngine({ onManualScrollPause });

    let page0Left = -1300;
    let page1Left = 40;

    vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 800 });
    engine.registerPageRef(0, {
      getBoundingClientRect: () => ({ left: page0Left, right: page0Left + 1160, top: 60, bottom: 760 }),
    });
    engine.registerPageRef(1, {
      getBoundingClientRect: () => ({ left: page1Left, right: page1Left + 1160, top: 60, bottom: 760 }),
    });
    engine.setActivePageIndex(0);

    // User switches to Page 1 for 2 seconds, then returns to Page 0 before 3s
    engine.handleViewportScroll(true);
    vi.advanceTimersByTime(2000);
    expect(onManualScrollPause).not.toHaveBeenCalled();

    page0Left = 40;
    page1Left = 1300;
    engine.handleViewportScroll(true);
    vi.advanceTimersByTime(2000);
    expect(onManualScrollPause).not.toHaveBeenCalled();

    // User switches to Page 1 and stays for full 3 seconds -> pauses
    page0Left = -1300;
    page1Left = 40;
    engine.handleViewportScroll(true);
    vi.advanceTimersByTime(2999);
    expect(onManualScrollPause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onManualScrollPause).toHaveBeenCalledTimes(1);

    engine.destroy();
  });

  it('scrolls horizontally on desktop/tablet and vertically on mobile', async () => {
    const scrollCalls = [];
    const fakeEl = {
      scrollIntoView: (opts) => {
        scrollCalls.push(opts);
        return Promise.resolve();
      },
    };
    const engine = new NotebookEngine({});
    engine.registerPageRef(0, fakeEl);

    vi.stubGlobal('window', { innerWidth: 1280, matchMedia: () => ({ matches: false }) });
    await engine.scrollToPage(0);
    expect(scrollCalls.at(-1)).toMatchObject({ inline: 'center', block: 'nearest' });

    vi.stubGlobal('window', { innerWidth: 390, matchMedia: () => ({ matches: false }) });
    await engine.scrollToPage(0);
    expect(scrollCalls.at(-1)).toMatchObject({ inline: 'nearest', block: 'start' });

    engine.destroy();
  });

  it('toggles playback controls visibility cleanly', () => {
    expect(usePlaybackStore.getState().controlsVisible).toBe(true);
    usePlaybackStore.getState().toggleControlsVisible();
    expect(usePlaybackStore.getState().controlsVisible).toBe(false);
    usePlaybackStore.getState().setControlsVisible(true);
    expect(usePlaybackStore.getState().controlsVisible).toBe(true);
  });
});
