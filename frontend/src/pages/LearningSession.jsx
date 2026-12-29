import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fetchOrCreateSession, patchSession } from '../api/client.js';
import { AttentionController } from '../components/attention/AttentionController.jsx';
import { Notebook } from '../components/notebook/Notebook.jsx';
import { NotebookToolbar } from '../components/notebook/NotebookToolbar.jsx';
import { PageNavigation } from '../components/notebook/PageNavigation.jsx';
import { PdfExportSheet } from '../components/notebook/PdfExportSheet.jsx';
import { AudioController } from '../components/player/AudioController.js';
import { PlaybackController } from '../components/player/PlaybackController.jsx';
import { TimelineController } from '../components/player/TimelineController.js';
import { NotebookEngine } from '../engine/NotebookEngine.js';
import { useNotebookStore } from '../store/notebookStore.js';
import { usePlaybackStore } from '../store/playbackStore.js';

export function LearningSession({
  notebookData,
  isBackendSession = false,
  onBackHome,
  onOpenFeedback,
}) {
  const [tocOpen, setTocOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(null);
  const [pdfError, setPdfError] = useState(null);
  const [compiledTimeline, setCompiledTimeline] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const scrollContainerRef = useRef(null);
  const controllerRef = useRef(null);
  const loadedNotebookIdRef = useRef(null);

  const notebookEngine = useMemo(
    () =>
      new NotebookEngine({
        onManualScrollPause: () => {
          controllerRef.current?.pause({ pausedByUserScroll: true });
        },
      }),
    [],
  );

  const audioController = useMemo(() => new AudioController(), []);

  const timelineController = useMemo(() => {
    const tc = new TimelineController({ notebookEngine, audioController });
    controllerRef.current = tc;
    return tc;
  }, [notebookEngine, audioController]);

  useEffect(() => {
    if (!notebookData) return undefined;
    if (loadedNotebookIdRef.current === notebookData.notebook_id) {
      timelineController.appendNotebookPages(notebookData);
      setCompiledTimeline(timelineController.getCompiledTimeline());
      return undefined;
    }
    loadedNotebookIdRef.current = notebookData.notebook_id;
    timelineController.loadNotebook(notebookData, { initialTimeMs: 0 });
    const compiled = timelineController.getCompiledTimeline();
    setCompiledTimeline(compiled);

    let active = true;
    if (isBackendSession && notebookData.notebook_id) {
      fetchOrCreateSession(notebookData.notebook_id)
        .then((sess) => {
          if (!active) return;
          setSessionId(sess.session_id);
          if (Array.isArray(sess.bookmarked_step_ids)) {
            useNotebookStore.getState().setBookmarkedStepIds(sess.bookmarked_step_ids);
          }
          const totalMs = compiled?.totalDurationMs || 0;
          const isMidLesson =
            sess.last_position_ms > 0 && (totalMs === 0 || sess.last_position_ms < totalMs - 1500);

          if (isMidLesson) {
            if (sess.view_mode) {
              useNotebookStore.getState().setViewMode(sess.view_mode);
            }
            timelineController.seek(sess.last_position_ms, { scrollInstant: true });
          }
        })
        .catch(() => {
          // Offline / demo session: local state only
        });
    }

    return () => {
      active = false;
      timelineController.destroy();
      notebookEngine.destroy();
    };
  }, [notebookData, isBackendSession, timelineController, notebookEngine]);

  // Persist bookmarks, page progress, and view mode to PostgreSQL session when active
  const currentPageIndex = useNotebookStore((s) => s.currentPageIndex);
  const bookmarkedStepIds = useNotebookStore((s) => s.bookmarkedStepIds);
  const viewMode = useNotebookStore((s) => s.viewMode);

  useEffect(() => {
    if (!sessionId) return undefined;
    const timer = setTimeout(() => {
      patchSession(sessionId, {
        current_page_index: currentPageIndex,
        last_position_ms: Math.round(usePlaybackStore.getState().currentTimeMs || 0),
        bookmarked_step_ids: bookmarkedStepIds,
        view_mode: viewMode,
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [sessionId, currentPageIndex, bookmarkedStepIds, viewMode]);

  // Detect page switches via manual scroll (never pauses on same page; pauses only after 3s away) + keyboard shortcuts
  useEffect(() => {
    const onScrollCheck = () => {
      const isPlaying = usePlaybackStore.getState().status === 'playing';
      notebookEngine.handleViewportScroll(isPlaying);
    };
    const onKeyDown = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA' || e.target?.tagName === 'SELECT') {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        usePlaybackStore.getState().toggleControlsVisible();
      } else if (e.key === ' ') {
        e.preventDefault();
        controllerRef.current?.togglePlayPause();
      } else if (e.key === 'ArrowRight') {
        controllerRef.current?.nextPage();
      } else if (e.key === 'ArrowLeft') {
        controllerRef.current?.prevPage();
      }
    };

    window.addEventListener('scroll', onScrollCheck, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScrollCheck);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [notebookEngine]);

  const status = usePlaybackStore((s) => s.status);
  const currentTimeMs = usePlaybackStore((s) => s.currentTimeMs);
  const activeSegmentId = usePlaybackStore((s) => s.activeSegmentId);
  const currentNarration = useMemo(() => {
    if (!compiledTimeline || !activeSegmentId) return null;
    return compiledTimeline.segmentById.get(activeSegmentId)?.narrationText || null;
  }, [compiledTimeline, activeSegmentId]);

  const handleDownloadPdf = () => {
    if (!notebookData || isExportingPdf) return;
    setPdfError(null);
    setPdfProgress(null);
    setIsExportingPdf(true);
  };

  return (
    <div className="min-h-screen bg-[#EDE6D6] dark:bg-[#16120E]">
      <NotebookToolbar
        onBackHome={onBackHome}
        onOpenToc={() => setTocOpen(true)}
        onOpenFeedback={onOpenFeedback}
        onDownloadPdf={handleDownloadPdf}
        isExportingPdf={isExportingPdf}
        pdfProgress={pdfProgress}
      />

      {pdfError && (
        <div className="mx-auto mt-2 max-w-xl rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-center text-xs text-red-900 font-ui dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          PDF export failed: {pdfError}
        </div>
      )}

      {status === 'idle' && currentTimeMs === 0 && (
        <div className="mx-auto mt-2 flex max-w-3xl justify-center px-4">
          <button
            type="button"
            onClick={() => timelineController.play()}
            className="inline-flex items-center gap-2 rounded-full bg-amber-800 px-5 py-2 text-sm font-semibold text-white shadow-md transition-transform hover:scale-[1.02] hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700 font-ui"
          >
            <span>▶ Start Guided Lesson</span>
          </button>
        </div>
      )}

      {/* Compact live caption strip (does not shift page height when hidden on idle) */}
      {currentNarration && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-14 z-25 mx-auto flex max-w-3xl justify-center px-4 text-center font-ui text-xs text-stone-700 dark:text-[#E8DDD1]"
        >
          <span className="inline-block max-w-full truncate rounded-full border border-stone-300/80 bg-[#FAF6EE]/95 px-4 py-1 shadow-xs backdrop-blur-xs dark:border-[#3A2E24] dark:bg-[#211A14]/95">
            {currentNarration}
          </span>
        </div>
      )}

      <Notebook
        timeline={compiledTimeline}
        notebookEngine={notebookEngine}
        timelineController={timelineController}
        onScrollContainerRef={(el) => {
          scrollContainerRef.current = el;
        }}
        onContainerScroll={() => {
          const isPlaying = usePlaybackStore.getState().status === 'playing';
          notebookEngine.handleViewportScroll(isPlaying);
        }}
        attentionOverlay={<AttentionController timeline={compiledTimeline} />}
      />

      <PlaybackController
        timeline={compiledTimeline}
        timelineController={timelineController}
      />

      <PageNavigation
        isOpen={tocOpen}
        onClose={() => setTocOpen(false)}
        onSelectPage={(idx) => timelineController.goToPage(idx)}
        onReplayStep={(opId) => timelineController.replayStep(opId)}
      />

      {isExportingPdf && compiledTimeline && (
        <PdfExportSheet
          notebook={notebookData}
          timeline={compiledTimeline}
          onProgress={(prog) => setPdfProgress(prog)}
          onComplete={() => {
            setIsExportingPdf(false);
            setPdfProgress(null);
          }}
          onError={(err) => {
            setIsExportingPdf(false);
            setPdfProgress(null);
            setPdfError(err?.message || 'Unable to render PDF');
          }}
        />
      )}
    </div>
  );
}
