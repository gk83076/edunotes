import React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTimeMs } from '../../engine/TimelineEngine.js';
import { useNotebookStore } from '../../store/notebookStore.js';
import { usePlaybackStore } from '../../store/playbackStore.js';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * Minimal floating bottom playback controller that can be collapsed/hidden to a tiny
 * unobtrusive corner pill so it never blocks the mathematical explanation.
 */
export function PlaybackController({ timeline, timelineController }) {
  const status = usePlaybackStore((s) => s.status);
  const currentTimeMs = usePlaybackStore((s) => s.currentTimeMs);
  const totalDurationMs = usePlaybackStore((s) => s.totalDurationMs);
  const playbackRate = usePlaybackStore((s) => s.playbackRate);
  const autoScrollPausedByUser = usePlaybackStore((s) => s.autoScrollPausedByUser);
  const audioMode = usePlaybackStore((s) => s.audioMode);
  const audioNotice = usePlaybackStore((s) => s.audioNotice);
  const controlsVisible = usePlaybackStore((s) => s.controlsVisible);
  const setControlsVisible = usePlaybackStore((s) => s.setControlsVisible);

  const notebook = useNotebookStore((s) => s.notebook);
  const currentPageIndex = useNotebookStore((s) => s.currentPageIndex);
  const viewMode = useNotebookStore((s) => s.viewMode);

  const pageCount = notebook?.pages?.length || 0;
  const isPlaying = status === 'playing' || status === 'buffering';
  const progressPct =
    totalDurationMs > 0 ? Math.min(100, (currentTimeMs / totalDurationMs) * 100) : 0;

  if (!controlsVisible) {
    return (
      <div className="pointer-events-none fixed bottom-3 right-3 z-40 flex items-center gap-2 font-ui">
        {autoScrollPausedByUser && (
          <button
            type="button"
            onClick={() => timelineController?.resumeFromSaved()}
            className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-md ring-1 ring-amber-300 hover:bg-amber-200"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Resume</span>
          </button>
        )}

        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-stone-300/90 bg-[#FAF6EE]/95 p-1 shadow-lg backdrop-blur-md dark:border-[#3A2E24] dark:bg-[#211A14]/95">
          <button
            type="button"
            onClick={() => timelineController?.togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-amber-800 text-white hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setControlsVisible(true)}
            title="Show playback controls (H)"
            aria-label="Show playback controls"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-200/70 dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-800 dark:text-amber-400" />
            <span>Controls</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-40 flex flex-col items-center gap-2 px-3 font-ui">
      {/* Manual scroll Resume pill */}
      {autoScrollPausedByUser && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-amber-300 bg-amber-50/95 px-4 py-1.5 text-xs font-medium text-amber-950 shadow-lg backdrop-blur-md dark:border-amber-700/60 dark:bg-[#2B2016]/95 dark:text-amber-100">
          <span>Paused while you inspect earlier notes</span>
          <button
            type="button"
            onClick={() => timelineController?.resumeFromSaved()}
            className="inline-flex items-center gap-1 rounded-full bg-amber-800 px-3 py-1 text-white hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700"
          >
            <RotateCw className="h-3 w-3" />
            <span>Resume</span>
          </button>
        </div>
      )}

      {/* Subtle audio notice if fallback active */}
      {audioNotice && (
        <div className="pointer-events-auto rounded-full border border-stone-300 bg-white/90 px-3 py-1 text-[11px] text-stone-600 shadow-xs dark:border-[#3A2E24] dark:bg-[#261E18]/90 dark:text-[#CBBBA9]">
          {audioNotice}
        </div>
      )}

      {/* Main compact dock */}
      <div className="pointer-events-auto flex w-full max-w-2xl flex-col gap-1.5 rounded-2xl border border-stone-300/90 bg-[#FAF6EE]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md dark:border-[#3A2E24] dark:bg-[#211A14]/95">
        {/* Scrubber with page boundary ticks */}
        <div className="relative flex items-center gap-2.5">
          <span className="w-10 text-right text-[11px] font-medium tabular-nums text-stone-600 dark:text-[#B5A495]">
            {formatTimeMs(currentTimeMs)}
          </span>

          <div className="relative flex flex-1 items-center">
            <input
              type="range"
              aria-label="Lesson timeline position"
              min={0}
              max={Math.max(1, totalDurationMs)}
              value={Math.min(currentTimeMs, Math.max(1, totalDurationMs))}
              onChange={(e) => timelineController?.seek(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-amber-800 dark:accent-amber-500"
            />
            {timeline?.pages?.slice(1).map((p) => {
              const leftPct =
                totalDurationMs > 0 ? (p.startMs / totalDurationMs) * 100 : 0;
              return (
                <span
                  key={p.pageId}
                  aria-hidden="true"
                  title={`Page ${p.pageIndex + 1}: ${p.title}`}
                  style={{ left: `${leftPct}%` }}
                  className="pointer-events-none absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2 bg-stone-400/80 dark:bg-[#8E7D6F]"
                />
              );
            })}
          </div>

          <span className="w-10 text-[11px] font-medium tabular-nums text-stone-600 dark:text-[#B5A495]">
            {formatTimeMs(totalDurationMs)}
          </span>
        </div>

        {/* Transport controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => timelineController?.prevPage()}
              disabled={currentPageIndex <= 0}
              title="Previous page"
              aria-label="Previous page"
              className="rounded-lg p-1.5 text-stone-700 hover:bg-stone-200/70 disabled:opacity-35 dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => timelineController?.togglePlayPause()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>
                    {viewMode === 'completed_notes'
                      ? 'Animate'
                      : currentTimeMs > 0 && currentTimeMs < totalDurationMs
                        ? 'Resume'
                        : 'Play'}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => timelineController?.nextPage()}
              disabled={currentPageIndex >= pageCount - 1}
              title="Next page"
              aria-label="Next page"
              className="rounded-lg p-1.5 text-stone-700 hover:bg-stone-200/70 disabled:opacity-35 dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-stone-600 dark:text-[#CBBBA9]">
            <span className="hidden sm:inline font-medium">
              Page {currentPageIndex + 1}/{pageCount}
            </span>
            <span className="hidden text-stone-300 sm:inline dark:text-[#3A2E24]">•</span>
            <span className="inline-flex items-center gap-1 text-[11px] text-stone-500 dark:text-[#B5A495]">
              {audioMode === 'kokoro' ? (
                <Volume2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-stone-400 dark:text-[#8E7D6F]" />
              )}
              <span className="hidden md:inline">
                {audioMode === 'kokoro' ? 'Tutor Voice' : `${Math.round(progressPct)}%`}
              </span>
            </span>

            <label className="inline-flex items-center gap-1">
              <span className="sr-only">Playback speed</span>
              <select
                value={playbackRate}
                onChange={(e) => timelineController?.setPlaybackRate(Number(e.target.value))}
                className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-medium text-stone-800 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#F3EAE0]"
              >
                {SPEED_OPTIONS.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}x
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setControlsVisible(false)}
              title="Hide playback controls (H)"
              aria-label="Hide playback controls"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 dark:text-[#CBBBA9] dark:hover:bg-[#31261E] dark:hover:text-[#F3EAE0]"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Hide</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
