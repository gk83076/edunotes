import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDemoNotebook, SAMPLE_NOTEBOOK } from '../../../data/sampleNotebook.js';
import { evaluateTimelineAt } from '../../../engine/TimelineEngine.js';
import { useNotebookStore } from '../../../store/notebookStore.js';
import { usePlaybackStore } from '../../../store/playbackStore.js';
import { AudioController } from '../AudioController.js';
import { TimelineController } from '../TimelineController.js';

describe('Full Demo Notebook Playback & React StrictMode Lifecycle', () => {
  let rafQueue = [];
  let nowMs = 0;

  beforeEach(() => {
    rafQueue = [];
    nowMs = 0;
    vi.stubGlobal('requestAnimationFrame', (cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('includes Kokoro Bella audio URLs on every segment of English and Hinglish demos', () => {
    for (const lang of ['en', 'hinglish']) {
      const nb = getDemoNotebook(lang);
      expect(nb.pages).toHaveLength(7);
      const segments = nb.pages.flatMap((p) => p.segments);
      expect(segments).toHaveLength(23);
      for (const seg of segments) {
        expect(seg.audio_url).toMatch(/^\/demo-audio\/(en|hinglish)_[a-f0-9]+\.wav$/);
        expect(seg.audio_duration_ms).toBeGreaterThan(1000);
      }
    }
  });

  it('survives React StrictMode destroy+remount and plays continuously through all 7 pages and 13 segments', () => {
    const scrolledPages = [];
    const notebookEngine = {
      scrollToPage: (idx) => scrolledPages.push(idx),
      destroy: () => {},
    };
    const audioController = new AudioController();
    const tc = new TimelineController({ notebookEngine, audioController });

    // Simulate React 19 StrictMode: mount -> destroy -> remount
    tc.loadNotebook(SAMPLE_NOTEBOOK, { initialTimeMs: 0 });
    tc.destroy();
    tc.loadNotebook(SAMPLE_NOTEBOOK, { initialTimeMs: 0 });

    tc.play();
    expect(usePlaybackStore.getState().status).toBe('playing');

    const visitedSegments = new Set();
    const visitedPages = new Set();
    let maxOpProgressMidSeg1 = 0;

    // Step through the entire timeline in 50ms animation frames
    while (usePlaybackStore.getState().status === 'playing' && rafQueue.length > 0) {
      const cb = rafQueue.shift();
      nowMs += 50;
      cb(nowMs);

      const st = usePlaybackStore.getState();
      if (st.activeSegmentId) visitedSegments.add(st.activeSegmentId);
      visitedPages.add(useNotebookStore.getState().currentPageIndex);

      if (st.currentTimeMs > 900 && st.currentTimeMs < 1500) {
        const snap = evaluateTimelineAt(tc.getCompiledTimeline(), st.currentTimeMs, 'animated');
        maxOpProgressMidSeg1 = Math.max(
          maxOpProgressMidSeg1,
          snap.opStates.get('p1_op1')?.progress || 0,
        );
      }
    }

    expect(usePlaybackStore.getState().status).toBe('completed');
    expect(maxOpProgressMidSeg1).toBeGreaterThan(0.3);
    expect(visitedSegments.size).toBe(23);
    expect([...visitedPages]).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(scrolledPages).toContain(6);
  });
});
