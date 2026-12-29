import { create } from 'zustand';

/**
 * Manages the active mathematical notebook document, semantic DOM element registry,
 * bookmarks, view mode ('animated' | 'completed_notes'), and page state.
 */
export const useNotebookStore = create((set, get) => ({
  notebook: null,
  viewMode: 'animated', // 'animated' | 'completed_notes'
  currentPageIndex: 0,
  bookmarkedStepIds: [],
  semanticElements: new Map(), // Map<semanticId, HTMLElement | SVGElement>

  setNotebook: (notebook) =>
    set({
      notebook,
      currentPageIndex: 0,
    }),

  setViewMode: (viewMode) => set({ viewMode }),

  toggleViewMode: () =>
    set((state) => ({
      viewMode: state.viewMode === 'animated' ? 'completed_notes' : 'animated',
    })),

  setCurrentPageIndex: (pageIndex) => {
    const pages = get().notebook?.pages || [];
    const clamped = Math.max(0, Math.min(pageIndex, Math.max(0, pages.length - 1)));
    set({ currentPageIndex: clamped });
  },

  toggleBookmark: (stepId) =>
    set((state) => {
      const exists = state.bookmarkedStepIds.includes(stepId);
      return {
        bookmarkedStepIds: exists
          ? state.bookmarkedStepIds.filter((id) => id !== stepId)
          : [...state.bookmarkedStepIds, stepId],
      };
    }),

  setBookmarkedStepIds: (bookmarkedStepIds) => set({ bookmarkedStepIds }),

  registerSemanticElement: (semanticId, element) => {
    if (!semanticId) return;
    const map = get().semanticElements;
    if (element) {
      map.set(semanticId, element);
    } else {
      map.delete(semanticId);
    }
  },

  getSemanticElement: (semanticId) => get().semanticElements.get(semanticId) || null,
}));
