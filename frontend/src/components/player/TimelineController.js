import { AnimationEngine } from '../../engine/AnimationEngine.js';
import {
  compileNotebookTimeline,
  evaluateTimelineAt,
  PAGE_TRANSITION_PAUSE_MS,
} from '../../engine/TimelineEngine.js';
import { useNotebookStore } from '../../store/notebookStore.js';
import { usePlaybackStore } from '../../store/playbackStore.js';

/**
 * Centralized TimelineController coordinating AnimationEngine, AudioController (when attached),
 * Zustand stores, and NotebookEngine auto-scrolling.
 */
export class TimelineController {
  constructor({ notebookEngine, audioController = null } = {}) {
    this.notebookEngine = notebookEngine;
    this.audioController = audioController;
    this.timeline = null;
    this.lastActivePageIndex = 0;
    this.lastActiveSegmentId = null;

    this.animationEngine = new AnimationEngine({
      onTick: this._handleTick,
      onComplete: this._handleComplete,
    });
  }

  loadNotebook(notebook, { initialTimeMs = 0 } = {}) {
    this.pause();
    this.timeline = compileNotebookTimeline(notebook);
    this.lastActivePageIndex = 0;
    this.lastActiveSegmentId = null;

    useNotebookStore.getState().setNotebook(notebook);
    usePlaybackStore.getState().resetPlayback();
    usePlaybackStore.getState().setTotalDurationMs(this.timeline.totalDurationMs);

    this.animationEngine.configure({
      totalDurationMs: this.timeline.totalDurationMs,
      playbackRate: usePlaybackStore.getState().playbackRate,
      onTick: this._handleTick,
      onComplete: this._handleComplete,
      externalClockReader: this.audioController
        ? () => this.audioController.getTimelineMs()
        : null,
    });

    if (this.audioController) {
      this.audioController.loadSegments(this.timeline.segments);
    }

    this.seek(initialTimeMs, { scrollInstant: true });
  }

  appendNotebookPages(updatedNotebook) {
    if (!updatedNotebook) return;
    this.timeline = compileNotebookTimeline(updatedNotebook);
    useNotebookStore.getState().setNotebook(updatedNotebook);
    usePlaybackStore.getState().setTotalDurationMs(this.timeline.totalDurationMs);
    this.animationEngine.configure({
      totalDurationMs: this.timeline.totalDurationMs,
    });
    if (this.audioController) {
      const currentSeg = this.audioController.currentSegmentId;
      const isPlaying = this.audioController.isPlaying;
      this.audioController.segments = this.timeline.segments;
      this.audioController.segmentMap = new Map(
        this.timeline.segments.map((s) => [s.segmentId, s]),
      );
      if (currentSeg && isPlaying) {
        this.audioController._preloadNextSegments(currentSeg, 3);
      }
    }
  }

  play() {
    if (!this.timeline || this.timeline.totalDurationMs === 0) return;

    const notebookState = useNotebookStore.getState();
    if (notebookState.viewMode === 'completed_notes') {
      notebookState.setViewMode('animated');
    }

    const playback = usePlaybackStore.getState();
    if (playback.status === 'completed' || playback.currentTimeMs >= this.timeline.totalDurationMs) {
      this.seek(0, { scrollInstant: true });
    }

    playback.setAutoScrollPausedByUser(false);
    playback.setStatus('playing');

    const { activeSegment } = evaluateTimelineAt(
      this.timeline,
      usePlaybackStore.getState().currentTimeMs,
      'animated',
    );
    if (activeSegment && this.audioController) {
      this.audioController.playFromTimelineMs(
        usePlaybackStore.getState().currentTimeMs,
        playback.playbackRate,
      );
    }

    this.notebookEngine?.scrollToPage(useNotebookStore.getState().currentPageIndex);
    this.animationEngine.start();
  }

  pause({ pausedByUserScroll = false } = {}) {
    this.animationEngine.pause();
    this.audioController?.pause();
    this.notebookEngine?.cancelAwayPauseTimer?.();
    const playback = usePlaybackStore.getState();
    if (pausedByUserScroll) {
      playback.setAutoScrollPausedByUser(true, playback.currentTimeMs);
    }
    if (playback.status === 'playing' || playback.status === 'buffering') {
      playback.setStatus('paused');
    }
  }

  togglePlayPause() {
    const status = usePlaybackStore.getState().status;
    if (status === 'playing' || status === 'buffering') {
      this.pause();
    } else {
      this.play();
    }
  }

  resumeFromSaved() {
    const savedMs = usePlaybackStore.getState().lastSavedPositionMs;
    usePlaybackStore.getState().setAutoScrollPausedByUser(false);
    this.seek(savedMs, { scrollInstant: false });
    this.play();
  }

  seek(ms, { scrollInstant = false } = {}) {
    if (!this.timeline) return;
    const clamped = Math.max(0, Math.min(ms, this.timeline.totalDurationMs));
    this.animationEngine.setTime(clamped);

    const snapshot = evaluateTimelineAt(
      this.timeline,
      clamped,
      useNotebookStore.getState().viewMode,
    );
    this.lastActivePageIndex = snapshot.pageIndex;
    useNotebookStore.getState().setCurrentPageIndex(snapshot.pageIndex);
    this.notebookEngine?.scrollToPage(snapshot.pageIndex, { instant: scrollInstant });

    const isPlaying = usePlaybackStore.getState().status === 'playing';
    if (this.audioController) {
      if (isPlaying) {
        this.audioController.playFromTimelineMs(
          clamped,
          usePlaybackStore.getState().playbackRate,
        );
      } else {
        this.audioController.seekTimelineMs(clamped);
      }
    }
  }

  goToPage(pageIndex, { autoPlay = false } = {}) {
    if (!this.timeline || !this.timeline.pages[pageIndex]) return;
    const targetMs = this.timeline.pages[pageIndex].startMs;
    this.seek(targetMs, { scrollInstant: false });
    if (autoPlay) {
      this.play();
    }
  }

  nextPage() {
    const current = useNotebookStore.getState().currentPageIndex;
    const count = this.timeline?.pages.length || 0;
    if (current + 1 < count) {
      const wasPlaying = usePlaybackStore.getState().status === 'playing';
      this.goToPage(current + 1, { autoPlay: wasPlaying });
    }
  }

  prevPage() {
    const current = useNotebookStore.getState().currentPageIndex;
    if (current > 0) {
      const wasPlaying = usePlaybackStore.getState().status === 'playing';
      this.goToPage(current - 1, { autoPlay: wasPlaying });
    }
  }

  replayStep(opId) {
    const op = this.timeline?.opById.get(opId);
    if (!op) return;
    const seg = this.timeline.segmentById.get(op.segmentId);
    const targetMs = seg ? seg.startMs : op.startMs;
    this.seek(targetMs, { scrollInstant: false });
    this.play();
  }

  setPlaybackRate(rate) {
    const safeRate = Math.max(0.5, Math.min(2.0, Number(rate) || 1));
    usePlaybackStore.getState().setPlaybackRate(safeRate);
    this.animationEngine.configure({ playbackRate: safeRate });
    this.audioController?.setPlaybackRate(safeRate);
  }

  getSnapshot(currentTimeMs, viewMode) {
    return evaluateTimelineAt(this.timeline, currentTimeMs, viewMode);
  }

  getCompiledTimeline() {
    return this.timeline;
  }

  _handleTick = (timeMs) => {
    if (!this.timeline) return;
    const viewMode = useNotebookStore.getState().viewMode;
    const snapshot = evaluateTimelineAt(this.timeline, timeMs, viewMode);

    if (snapshot.pageIndex !== this.lastActivePageIndex) {
      this.lastActivePageIndex = snapshot.pageIndex;
      useNotebookStore.getState().setCurrentPageIndex(snapshot.pageIndex);
      this.notebookEngine?.setActivePageIndex?.(snapshot.pageIndex);
      if (usePlaybackStore.getState().status === 'playing') {
        this.notebookEngine?.scrollToPage(snapshot.pageIndex);
      }
    }

    const nextSegId = snapshot.activeSegment?.segmentId || null;
    if (
      nextSegId &&
      nextSegId !== this.lastActiveSegmentId &&
      usePlaybackStore.getState().status === 'playing' &&
      this.audioController
    ) {
      this.audioController.ensureSegmentPlaying(
        nextSegId,
        timeMs,
        usePlaybackStore.getState().playbackRate,
      );
    }
    this.lastActiveSegmentId = nextSegId;

    usePlaybackStore.getState().setActiveTimelineState({
      currentTimeMs: timeMs,
      activeSegmentId: nextSegId,
      activeOpId: snapshot.activeOpId,
      activeCues: snapshot.activeCues,
    });
  };

  _handleComplete = () => {
    this.audioController?.pause();
    usePlaybackStore.getState().setStatus('completed');
  };

  destroy() {
    this.animationEngine.destroy();
    this.audioController?.destroy?.();
  }
}

export { PAGE_TRANSITION_PAUSE_MS };
