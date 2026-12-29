import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_NOTEBOOK } from '../../../data/sampleNotebook.js';
import { useNotebookStore } from '../../../store/notebookStore.js';
import { usePlaybackStore } from '../../../store/playbackStore.js';
import { AudioController } from '../AudioController.js';
import { TimelineController } from '../TimelineController.js';

describe('TimelineController & AudioController', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('clamps playback speeds strictly to [0.5x, 2.0x] and manages page transitions', () => {
    const scrolled = [];
    const notebookEngine = {
      scrollToPage: (idx) => scrolled.push(idx),
      setActivePageIndex: () => {},
      cancelAwayPauseTimer: () => {},
      destroy: () => {},
    };
    const tc = new TimelineController({ notebookEngine, audioController: null });
    tc.loadNotebook(SAMPLE_NOTEBOOK, { initialTimeMs: 0 });

    tc.setPlaybackRate(0.1);
    expect(usePlaybackStore.getState().playbackRate).toBe(0.5);

    tc.setPlaybackRate(4.0);
    expect(usePlaybackStore.getState().playbackRate).toBe(2.0);

    tc.setPlaybackRate(0.5);
    expect(usePlaybackStore.getState().playbackRate).toBe(0.5);

    // Navigate next and previous page cleanly
    tc.nextPage();
    expect(useNotebookStore.getState().currentPageIndex).toBe(1);
    expect(scrolled[scrolled.length - 1]).toBe(1);

    tc.prevPage();
    expect(useNotebookStore.getState().currentPageIndex).toBe(0);

    // Completing from completed_notes switches back to animated on play()
    useNotebookStore.getState().setViewMode('completed_notes');
    tc.play();
    expect(useNotebookStore.getState().viewMode).toBe('animated');
    expect(usePlaybackStore.getState().status).toBe('playing');

    // Manual scroll pause records lastSavedPositionMs and resumes cleanly
    tc.pause({ pausedByUserScroll: true });
    expect(usePlaybackStore.getState().autoScrollPausedByUser).toBe(true);
    tc.resumeFromSaved();
    expect(usePlaybackStore.getState().autoScrollPausedByUser).toBe(false);
    expect(usePlaybackStore.getState().status).toBe('playing');

    tc.destroy();
  });

  it('keeps /demo-audio/ local while resolving /storage/ audio assets safely', () => {
    const controller = new AudioController();
    controller.loadSegments([
      {
        segmentId: 'seg_demo',
        narrationText: 'Demo clip',
        audioUrl: '/demo-audio/en_clip.wav',
        startMs: 0,
        endMs: 2000,
      },
      {
        segmentId: 'seg_api',
        narrationText: 'API clip',
        audioUrl: '/storage/audio/clip.wav',
        startMs: 2000,
        endMs: 4000,
      },
    ]);

    expect(controller.segmentMap.get('seg_demo')?.audioUrl).toBe('/demo-audio/en_clip.wav');
    expect(controller.segmentMap.get('seg_api')?.audioUrl).toContain('/storage/audio/clip.wav');
    controller.destroy();
  });
});
