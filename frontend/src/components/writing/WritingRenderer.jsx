import React, { useEffect, useRef } from 'react';
import { Lightbulb, AlertCircle } from 'lucide-react';
import { useNotebookStore } from '../../store/notebookStore.js';
import { EquationRenderer } from './EquationRenderer.jsx';

const CALLOUT_STYLES = {
  blue: {
    box: 'border-l-4 border-[#8B5A2B] bg-amber-50/80 text-amber-950 dark:border-amber-500 dark:bg-amber-950/45 dark:text-amber-100',
    title: 'text-[#7C4A21] dark:text-amber-300',
    Icon: Lightbulb,
  },
  green: {
    box: 'border-l-4 border-emerald-700 bg-emerald-50/75 text-emerald-950 dark:bg-emerald-950/45 dark:text-emerald-100',
    title: 'text-emerald-800 dark:text-emerald-300',
    Icon: Lightbulb,
  },
  red: {
    box: 'border-l-4 border-red-700 bg-red-50/75 text-red-950 dark:bg-red-950/45 dark:text-red-100',
    title: 'text-red-800 dark:text-red-300',
    Icon: AlertCircle,
  },
};

export const WritingRenderer = React.memo(function WritingRenderer({
  op,
  state,
  overlays = [],
  onReplayStep,
}) {
  const ref = useRef(null);
  const registerSemanticElement = useNotebookStore((s) => s.registerSemanticElement);

  useEffect(() => {
    const el = ref.current;
    if (state.visible && el && op.opType !== 'render_equation' && op.opType !== 'box_result') {
      registerSemanticElement(op.semanticId, el);
    }
    return () => {
      if (op.opType !== 'render_equation' && op.opType !== 'box_result') {
        registerSemanticElement(op.semanticId, null);
      }
    };
  }, [op.opType, op.semanticId, registerSemanticElement, state.visible]);

  if (!state.visible) return null;

  const clipRight = Math.max(0, (1 - state.progress) * 100);

  switch (op.opType) {
    case 'write_heading': {
      return (
        <div
          ref={ref}
          data-semantic-id={op.semanticId}
          className="mb-3 border-b border-stone-300/80 pb-1.5 dark:border-[#3A2E24]"
        >
          {op.payload?.pageBadge && (
            <span className="mb-0.5 inline-block rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-900 dark:bg-amber-950/70 dark:text-amber-200 font-ui">
              {op.payload.pageBadge}
            </span>
          )}
          <h2
            className="progressive-clip font-heading-hand text-2xl font-bold text-stone-900 sm:text-3xl dark:text-[#F3EAE0]"
            style={{ clipPath: `inset(0 ${clipRight}% 0 0)` }}
          >
            {op.payload?.text || op.payload?.title || op.payload?.heading || ''}
          </h2>
          <svg
            aria-hidden="true"
            viewBox="0 0 280 8"
            preserveAspectRatio="none"
            className="mt-1 h-2 w-48"
          >
            <path
              d="M 2 5 Q 110 1, 276 5"
              fill="none"
              className="stroke-[#7C4A21] dark:stroke-amber-400"
              strokeWidth="2.4"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={clipRight}
            />
          </svg>
        </div>
      );
    }

    case 'reveal_text': {
      const toneClass =
        op.payload?.tone === 'blue'
          ? 'text-[#6E3F19] dark:text-amber-300'
          : op.payload?.tone === 'green'
            ? 'text-emerald-900 dark:text-emerald-300'
            : op.payload?.tone === 'red'
              ? 'text-red-900 dark:text-red-300'
              : 'text-stone-800 dark:text-[#E8DDD1]';

      return (
        <p
          ref={ref}
          data-semantic-id={op.semanticId}
          onClick={() => onReplayStep?.(op.opId)}
          title="Click to replay this explanation"
          className={`progressive-clip my-2 cursor-pointer font-handwriting text-lg leading-[32px] transition-colors hover:text-[#7C4A21] dark:hover:text-amber-300 sm:text-[19px] ${toneClass}`}
          style={{
            clipPath: `inset(0 ${clipRight}% 0 0)`,
            opacity: state.progress > 0.02 ? 1 : 0,
          }}
        >
          {op.payload?.text}
        </p>
      );
    }

    case 'render_equation':
      return (
        <EquationRenderer
          op={op}
          state={state}
          overlays={overlays}
          onReplayStep={onReplayStep}
          isBoxedResult={false}
        />
      );

    case 'box_result':
      return (
        <EquationRenderer
          op={op}
          state={state}
          overlays={overlays}
          onReplayStep={onReplayStep}
          isBoxedResult={true}
        />
      );

    case 'callout_note': {
      const tone = op.payload?.tone || 'green';
      const style = CALLOUT_STYLES[tone] || CALLOUT_STYLES.green;
      const Icon = style.Icon;
      return (
        <aside
          ref={ref}
          data-semantic-id={op.semanticId}
          className={`my-2.5 rounded-r-lg px-3.5 py-2.5 shadow-xs transition-all ${style.box}`}
          style={{
            opacity: Math.min(1, state.progress * 2.2),
            transform: `translateY(${(1 - Math.min(1, state.progress * 1.5)) * 8}px)`,
          }}
        >
          <div className={`mb-1.5 flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold leading-normal font-ui ${style.title}`}>
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{op.payload?.title || 'Observation'}</span>
          </div>
          <p className="block font-handwriting text-[17px] leading-relaxed">
            {op.payload?.text || op.payload?.content || op.payload?.message || ''}
          </p>
        </aside>
      );
    }

    default:
      return null;
  }
});
