import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  FileDown,
  Loader2,
  MessageSquare,
  Moon,
  PlayCircle,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { useNotebookStore } from '../../store/notebookStore.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { useThemeStore } from '../../store/themeStore.js';

/**
 * Compact top toolbar keeping the notebook itself dominant (>90% of viewport).
 */
export function NotebookToolbar({
  onBackHome,
  onOpenToc,
  onOpenFeedback,
  onDownloadPdf,
  isExportingPdf = false,
  pdfProgress = null,
}) {
  const notebook = useNotebookStore((s) => s.notebook);
  const currentPageIndex = useNotebookStore((s) => s.currentPageIndex);
  const viewMode = useNotebookStore((s) => s.viewMode);
  const toggleViewMode = useNotebookStore((s) => s.toggleViewMode);
  const controlsVisible = usePlaybackStore((s) => s.controlsVisible);
  const toggleControlsVisible = usePlaybackStore((s) => s.toggleControlsVisible);
  const preference = useThemeStore((s) => s.preference);
  const systemIsDark = useThemeStore((s) => s.systemIsDark);
  const toggleLightDark = useThemeStore((s) => s.toggleLightDark);
  const isDarkRendered = preference === 'dark' || (preference === 'system' && systemIsDark);

  const pageCount = notebook?.pages?.length || 0;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-300/80 bg-[#F4EFE4]/90 backdrop-blur-md font-ui dark:border-[#33271E] dark:bg-[#1B1510]/90">
      <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200/70 dark:text-[#E8DDD1] dark:hover:bg-[#2A211A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Home</span>
          </button>
          <span className="hidden text-stone-300 sm:inline dark:text-[#3A2E24]">|</span>
          <span className="truncate text-sm font-semibold text-stone-800 dark:text-[#F3EAE0]">
            EduNotes Interactive Tutor
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="hidden rounded-md bg-stone-200/70 px-2.5 py-1 text-xs font-medium text-stone-700 sm:inline-block dark:bg-[#261E18] dark:text-[#CBBBA9]">
            Page {currentPageIndex + 1} / {pageCount}
          </span>

          <button
            type="button"
            onClick={toggleLightDark}
            aria-label={isDarkRendered ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDarkRendered ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-lg border border-stone-300 bg-white/80 p-1.5 text-stone-700 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
          >
            {isDarkRendered ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={toggleViewMode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
            title="Switch between animated teaching and full completed notes"
          >
            {viewMode === 'animated' ? (
              <>
                <Eye className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                <span className="hidden sm:inline">Completed Notes</span>
              </>
            ) : (
              <>
                <PlayCircle className="h-3.5 w-3.5 text-amber-800 dark:text-amber-400" />
                <span className="hidden sm:inline">Animated Mode</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={toggleControlsVisible}
            title={controlsVisible ? 'Hide playback controls (H)' : 'Show playback controls (H)'}
            aria-label={controlsVisible ? 'Hide playback controls' : 'Show playback controls'}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
          >
            {controlsVisible ? (
              <EyeOff className="h-3.5 w-3.5 text-stone-600 dark:text-[#CBBBA9]" />
            ) : (
              <SlidersHorizontal className="h-3.5 w-3.5 text-amber-800 dark:text-amber-400" />
            )}
            <span className="hidden md:inline">
              {controlsVisible ? 'Hide Controls' : 'Show Controls'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenToc}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-800 dark:text-amber-400" />
            <span className="hidden sm:inline">Contents</span>
          </button>

          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              title="Send feedback on this lesson"
              aria-label="Send feedback"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#E8DDD1] dark:hover:bg-[#31261E]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-amber-800 dark:text-amber-400" />
              <span className="hidden lg:inline">Feedback</span>
            </button>
          )}

          {onDownloadPdf && (
            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isExportingPdf}
              title="Download all pages as PDF notes"
              aria-label="Download Notes PDF"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-700 disabled:opacity-65"
            >
              {isExportingPdf ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {pdfProgress
                      ? `PDF ${pdfProgress.current}/${pdfProgress.total}`
                      : 'Preparing PDF...'}
                  </span>
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Download Notes</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
