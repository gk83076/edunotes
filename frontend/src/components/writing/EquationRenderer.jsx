import React, { useEffect, useMemo, useRef } from 'react';
import katex from 'katex';
import { Bookmark, RotateCcw } from 'lucide-react';
import { useNotebookStore } from '../../store/notebookStore.js';

const TONE_STYLES = {
  blue: {
    border: 'border-[#8B5A2B]/40 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-950/35',
    badge: 'text-[#6E3F19] bg-amber-100/85 dark:text-amber-200 dark:bg-amber-900/50',
  },
  green: {
    border: 'border-emerald-700/35 bg-emerald-50/55 dark:border-emerald-500/40 dark:bg-emerald-950/35',
    badge: 'text-emerald-800 bg-emerald-100/80 dark:text-emerald-200 dark:bg-emerald-900/60',
  },
  red: {
    border: 'border-red-700/35 bg-red-50/55 dark:border-red-500/40 dark:bg-red-950/35',
    badge: 'text-red-800 bg-red-100/80 dark:text-red-200 dark:bg-red-900/60',
  },
  normal: {
    border: 'border-stone-300/70 bg-white/55 dark:border-[#3A2E24] dark:bg-[#2A211A]/65',
    badge: 'text-stone-600 bg-stone-200/70 dark:text-[#CBBBA9] dark:bg-[#3A2E24]/80',
  },
};

export const EquationRenderer = React.memo(function EquationRenderer({
  op,
  state,
  overlays = [],
  onReplayStep,
  isBoxedResult = false,
}) {
  const containerRef = useRef(null);
  const registerSemanticElement = useNotebookStore((s) => s.registerSemanticElement);
  const toggleBookmark = useNotebookStore((s) => s.toggleBookmark);
  const isBookmarked = useNotebookStore((s) => s.bookmarkedStepIds.includes(op.opId));

  useEffect(() => {
    const el = containerRef.current;
    if (state.visible && el) {
      registerSemanticElement(op.semanticId, el);
    }
    return () => {
      registerSemanticElement(op.semanticId, null);
    };
  }, [op.semanticId, registerSemanticElement, state.visible]);

  const latexContent =
    op.payload?.latex ||
    op.payload?.text ||
    op.payload?.equation ||
    op.payload?.expression ||
    op.payload?.answer ||
    '';

  const html = useMemo(() => {
    try {
      return katex.renderToString(latexContent, {
        displayMode: true,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return latexContent;
    }
  }, [latexContent]);

  if (!state.visible) return null;

  const tone = isBoxedResult ? 'red' : op.payload?.tone || 'normal';
  const style = TONE_STYLES[tone] || TONE_STYLES.normal;
  const clipRight = Math.max(0, (1 - state.progress) * 100);

  const highlightOverlay = overlays.find((o) => o.op.opType === 'highlight_equation');
  const underlineOverlay = overlays.find((o) => o.op.opType === 'underline_expression');
  const circleOverlay = overlays.find((o) => o.op.opType === 'circle_value');

  return (
    <div
      ref={containerRef}
      data-semantic-id={op.semanticId}
      className={`group relative my-2 rounded-lg border px-3.5 py-2.5 transition-shadow ${style.border} ${
        state.isActive ? 'active-op-ring ring-2 ring-amber-700/25 dark:ring-amber-500/35' : ''
      } ${isBoxedResult ? 'border-2 border-red-700 bg-red-50/75 dark:border-red-500/70 dark:bg-red-950/40 shadow-sm' : ''}`}
    >
      {/* Highlight sweep overlay */}
      {highlightOverlay && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-lg bg-amber-300/25 transition-all"
          style={{
            clipPath: `inset(0 ${Math.max(0, (1 - highlightOverlay.state.progress) * 100)}% 0 0)`,
          }}
        />
      )}

      {/* Hand-drawn circle overlay */}
      {circleOverlay && (
        <svg
          aria-hidden="true"
          viewBox="0 0 400 90"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          <ellipse
            cx="200"
            cy="45"
            rx="194"
            ry="40"
            fill="none"
            stroke="#15803D"
            strokeWidth="2.5"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={Math.max(0, (1 - circleOverlay.state.progress) * 100)}
          />
        </svg>
      )}

      <div className="relative z-10 flex items-center justify-between gap-2 pb-1">
        <span className={`rounded px-2 py-0.5 text-xs font-medium font-ui ${style.badge}`}>
          {op.payload?.label || (isBoxedResult ? 'Final Result' : 'Equation')}
        </span>

        <div className="pdf-hide flex items-center gap-1 opacity-75 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={() => onReplayStep?.(op.opId)}
            title="Replay explanation for this step"
            aria-label="Replay explanation for this step"
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-ui text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 dark:text-[#CBBBA9] dark:hover:bg-[#31261E] dark:hover:text-[#F3EAE0]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Replay</span>
          </button>
          <button
            type="button"
            onClick={() => toggleBookmark(op.opId)}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark this derivation'}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark this derivation'}
            className={`rounded p-1 transition-colors ${
              isBookmarked
                ? 'text-amber-600 hover:bg-amber-100/70 dark:text-amber-400 dark:hover:bg-amber-950/50'
                : 'text-stone-500 hover:bg-stone-200/70 hover:text-stone-800 dark:text-[#B5A495] dark:hover:bg-[#31261E] dark:hover:text-[#F3EAE0]'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-amber-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* KaTeX equation body with smooth progressive reveal */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onReplayStep?.(op.opId)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onReplayStep?.(op.opId);
          }
        }}
        title="Click equation to replay its explanation"
        className="progressive-clip relative z-10 cursor-pointer text-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 dark:focus-visible:ring-amber-500 rounded dark:text-[#F3EAE0]"
        style={{
          clipPath: `inset(0 ${clipRight}% 0 0)`,
          opacity: state.progress > 0.02 ? 1 : 0,
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {isBoxedResult && op.payload?.caption && (
        <p className="relative z-10 mt-1 text-center font-handwriting text-base text-red-800 dark:text-red-300">
          {op.payload.caption}
        </p>
      )}

      {/* Hand-drawn underline overlay */}
      {underlineOverlay && (
        <svg
          aria-hidden="true"
          viewBox="0 0 300 12"
          preserveAspectRatio="none"
          className="pointer-events-none relative z-10 mt-1 h-2.5 w-full"
        >
          <path
            d="M 4 7 Q 95 2, 160 7 T 296 6"
            fill="none"
            className="stroke-[#7C4A21] dark:stroke-amber-400"
            strokeWidth="2.4"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={Math.max(0, (1 - underlineOverlay.state.progress) * 100)}
          />
        </svg>
      )}
    </div>
  );
});
