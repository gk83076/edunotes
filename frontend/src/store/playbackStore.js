import { create } from 'zustand';

/**
 * Manages playback state, timeline cursor, narration speed, manual scroll interruption,
 * and active segment / visual operation tracking.
 */
export const usePlaybackStore = create((set) => ({
  status: 'idle', // 'idle' | 'playing' | 'paused' | 'buffering' | 'completed'
  currentTimeMs: 0,
  totalDurationMs: 0,
  playbackRate: 1,
  activeSegmentId: null,
  activeOpId: null,
  activeCues: [],
  autoScrollPausedByUser: false,
  lastSavedPositionMs: 0,
  audioMode: 'timer', // 'timer' | 'kokoro' | 'speech_fallback'
  audioNotice: null,
  controlsVisible: true,

  setStatus: (status) => set({ status }),
  setControlsVisible: (controlsVisible) => set({ controlsVisible }),
  toggleControlsVisible: () =>
    set((state) => ({ controlsVisible: !state.controlsVisible })),
  setCurrentTimeMs: (currentTimeMs) => set({ currentTimeMs }),
  setTotalDurationMs: (totalDurationMs) => set({ totalDurationMs }),
  setPlaybackRate: (playbackRate) => set({ playbackRate }),
  setActiveTimelineState: ({
    currentTimeMs,
    activeSegmentId,
    activeOpId,
    activeCues,
  }) =>
    set((state) => ({
      currentTimeMs: currentTimeMs ?? state.currentTimeMs,
      activeSegmentId: activeSegmentId !== undefined ? activeSegmentId : state.activeSegmentId,
      activeOpId: activeOpId !== undefined ? activeOpId : state.activeOpId,
      activeCues: activeCues !== undefined ? activeCues : state.activeCues,
    })),

  setAutoScrollPausedByUser: (autoScrollPausedByUser, savedMs = null) =>
    set((state) => ({
      autoScrollPausedByUser,
      lastSavedPositionMs: savedMs !== null ? savedMs : state.lastSavedPositionMs,
    })),

  setAudioState: ({ audioMode, audioNotice }) =>
    set((state) => ({
      audioMode: audioMode ?? state.audioMode,
      audioNotice: audioNotice !== undefined ? audioNotice : state.audioNotice,
    })),

  resetPlayback: () =>
    set({
      status: 'idle',
      currentTimeMs: 0,
      activeSegmentId: null,
      activeOpId: null,
      activeCues: [],
      autoScrollPausedByUser: false,
      lastSavedPositionMs: 0,
    }),
}));
