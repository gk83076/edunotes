import React from 'react';
import { BookOpen, Bookmark, X } from 'lucide-react';
import { useNotebookStore } from '../../store/notebookStore.js';

/**
 * Slide-over drawer for Table of Contents (pages) and student bookmarks.
 */
export function PageNavigation({ isOpen, onClose, onSelectPage, onReplayStep }) {
  const notebook = useNotebookStore((s) => s.notebook);
  const currentPageIndex = useNotebookStore((s) => s.currentPageIndex);
  const bookmarkedStepIds = useNotebookStore((s) => s.bookmarkedStepIds);

  if (!isOpen || !notebook) return null;

  const bookmarkedDetails = [];
  for (const page of notebook.pages || []) {
    for (const seg of page.segments || []) {
      for (const op of seg.operations || []) {
        if (bookmarkedStepIds.includes(op.op_id)) {
          bookmarkedDetails.push({
            opId: op.op_id,
            pageNumber: page.page_number,
            label: op.payload?.label || op.payload?.latex || op.semantic_id,
          });
        }
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-900/30 dark:bg-black/50 backdrop-blur-[1px]">
      <div
        className="flex h-full w-80 max-w-[90vw] flex-col border-l border-stone-300 bg-[#FAF6EE] p-5 shadow-2xl font-ui dark:border-[#33271E] dark:bg-[#1B1510] dark:text-[#F3EAE0]"
        role="dialog"
        aria-label="Notebook table of contents and bookmarks"
      >
        <div className="mb-4 flex items-center justify-between border-b border-stone-300 pb-3 dark:border-[#33271E]">
          <div className="flex items-center gap-2 font-semibold text-stone-900 dark:text-[#F3EAE0]">
            <BookOpen className="h-4 w-4 text-amber-800 dark:text-amber-400" />
            <span>Notebook Outline</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close outline"
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-200/70 hover:text-stone-900 dark:text-[#B5A495] dark:hover:bg-[#2A211A] dark:hover:text-[#F3EAE0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-6">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-[#B5A495]">
              Pages ({notebook.pages.length})
            </h3>
            <ul className="space-y-1.5">
              {notebook.pages.map((page, idx) => {
                const active = idx === currentPageIndex;
                return (
                  <li key={page.page_id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPage?.(idx);
                        onClose?.();
                      }}
                      className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        active
                          ? 'bg-amber-800 text-white font-medium dark:bg-amber-600'
                          : 'text-stone-700 hover:bg-amber-100/70 dark:text-[#E8DDD1] dark:hover:bg-[#2A211A]'
                      }`}
                    >
                      <div className="text-xs opacity-75">Page {page.page_number}</div>
                      <div className="line-clamp-2">{page.title}</div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-[#B5A495]">
              <Bookmark className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>Bookmarks ({bookmarkedDetails.length})</span>
            </h3>
            {bookmarkedDetails.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-[#8E7D6F]">
                Click the bookmark icon on any equation to save it here.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {bookmarkedDetails.map((item) => (
                  <li key={item.opId}>
                    <button
                      type="button"
                      onClick={() => {
                        onReplayStep?.(item.opId);
                        onClose?.();
                      }}
                      className="w-full rounded-lg border border-stone-300/70 bg-white/70 px-3 py-2 text-left text-xs hover:border-amber-700 dark:border-[#3A2E24] dark:bg-[#261E18] dark:hover:border-amber-500"
                    >
                      <div className="font-semibold text-amber-800 dark:text-amber-400">Page {item.pageNumber}</div>
                      <div className="truncate text-stone-700 dark:text-[#E8DDD1]">{item.label}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
