import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { evaluateTimelineAt } from '../../engine/TimelineEngine.js';
import { useNotebookStore } from '../../store/notebookStore.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { NotebookPage } from './NotebookPage.jsx';

/**
 * Responsive notebook container:
 * - Mobile (<640px): vertical scrollable sequence of pages.
 * - Tablet & Desktop (>=640px): horizontal snap-aligned pages sized to fit the viewport cleanly.
 */
export function Notebook({
  timeline,
  notebookEngine,
  timelineController,
  attentionOverlay,
  onScrollContainerRef,
  onContainerScroll,
}) {
  const notebook = useNotebookStore((s) => s.notebook);
  const viewMode = useNotebookStore((s) => s.viewMode);
  const currentPageIndex = useNotebookStore((s) => s.currentPageIndex);
  const currentTimeMs = usePlaybackStore((s) => s.currentTimeMs);
  const [questionExpanded, setQuestionExpanded] = useState(false);

  const snapshot = useMemo(
    () => evaluateTimelineAt(timeline, currentTimeMs, viewMode),
    [timeline, currentTimeMs, viewMode],
  );

  if (!notebook) return null;

  const pageCount = notebook.pages.length;

  return (
    <div className="relative mx-auto flex w-full flex-col px-3 pb-16 pt-2 sm:px-0 sm:pb-4">
      {/* Compact Problem Statement strip (collapsible on tablet/desktop so page fits screen) */}
      <div className="mx-auto mb-3 w-full max-w-[min(92vw,1180px)] sm:mb-2">
        <div className="rounded-xl border border-amber-900/15 bg-[#FAF6EE]/90 px-4 py-2 shadow-2xs dark:border-[#3A2E24] dark:bg-[#211A14]/95">
          <button
            type="button"
            onClick={() => setQuestionExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-900 font-ui dark:bg-amber-950/70 dark:text-amber-300">
                Problem
              </span>
              <span
                className={`font-handwriting text-base text-stone-900 sm:text-lg dark:text-[#F3EAE0] ${
                  questionExpanded ? '' : 'truncate'
                }`}
              >
                {notebook.question}
              </span>
            </div>
            <span className="shrink-0 text-stone-500 dark:text-[#B5A495]">
              {questionExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>
        </div>
      </div>

      {/* Responsive Pages Track: vertical on mobile (<640px), horizontal snap spread on tablet & desktop */}
      <div className="relative">
        {/* Desktop/Tablet quick page-flip edge buttons */}
        {currentPageIndex > 0 && (
          <button
            type="button"
            onClick={() => timelineController?.prevPage()}
            aria-label="Previous page"
            title="Previous page (Left Arrow)"
            className="hidden sm:flex fixed left-3 top-1/2 z-30 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-stone-300/90 bg-[#FAF6EE]/90 text-stone-700 shadow-md backdrop-blur-xs hover:bg-white hover:text-amber-800 dark:border-[#3A2E24] dark:bg-[#211A14]/90 dark:text-[#E8DDD1] dark:hover:bg-[#2A211A] dark:hover:text-amber-400"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {currentPageIndex < pageCount - 1 && (
          <button
            type="button"
            onClick={() => timelineController?.nextPage()}
            aria-label="Next page"
            title="Next page (Right Arrow)"
            className="hidden sm:flex fixed right-3 top-1/2 z-30 h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-stone-300/90 bg-[#FAF6EE]/90 text-stone-700 shadow-md backdrop-blur-xs hover:bg-white hover:text-amber-800 dark:border-[#3A2E24] dark:bg-[#211A14]/90 dark:text-[#E8DDD1] dark:hover:bg-[#2A211A] dark:hover:text-amber-400"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <div
          ref={onScrollContainerRef}
          onScroll={onContainerScroll}
          className="w-full sm:overflow-x-auto sm:snap-x sm:snap-mandatory sm:px-[4vw] sm:pb-2"
        >
          <div className="relative flex flex-col gap-6 sm:w-max sm:flex-row sm:items-stretch sm:gap-8">
            {notebook.pages.map((page, idx) => (
              <NotebookPage
                key={page.page_id}
                page={page}
                pageIndex={idx}
                isCurrentPage={idx === currentPageIndex}
                opStates={snapshot.opStates}
                overlaysByTarget={snapshot.overlaysByTarget}
                registerPageRef={(i, el) => notebookEngine?.registerPageRef(i, el)}
                onReplayStep={(opId) => timelineController?.replayStep(opId)}
              />
            ))}

            {/* AttentionController overlay stays locked to the inner pages wrapper */}
            {attentionOverlay}
          </div>
        </div>
      </div>
    </div>
  );
}
