import React, { useEffect, useMemo, useRef } from 'react';
import { OVERLAY_OP_TYPES } from '../../engine/TimelineEngine.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { DiagramRenderer } from '../writing/DiagramRenderer.jsx';
import { WritingRenderer } from '../writing/WritingRenderer.jsx';

/**
 * Renders one logical stage (page) of the mathematical notebook.
 * Adapts layout automatically:
 *  - Mobile (<640px): full-width vertical page flow.
 *  - Tablet (640px–1023px): horizontal snap page sized cleanly to the tablet viewport.
 *  - Desktop (>=1024px): horizontal landscape spread fitting one complete page per screen
 *    (using a 2-column side-by-side layout whenever a geometric diagram is present).
 */
export const NotebookPage = React.memo(function NotebookPage({
  page,
  pageIndex,
  isCurrentPage,
  opStates,
  overlaysByTarget,
  registerPageRef,
  onReplayStep,
}) {
  const sectionRef = useRef(null);
  const activeOpId = usePlaybackStore((s) => s.activeOpId);
  const playbackStatus = usePlaybackStore((s) => s.status);

  const { writingItems, diagramItems, diagramMap } = useMemo(() => {
    const diagrams = new Map();
    const writing = [];
    const diagList = [];
    const seenDiagramIds = new Set();

    for (const seg of page.segments || []) {
      for (const op of seg.operations || []) {
        if (OVERLAY_OP_TYPES.has(op.op_type)) continue;

        if (op.op_type === 'draw_diagram') {
          const dId = op.payload?.diagram_id || op.op_id;
          const existing = diagrams.get(dId) || {
            diagramId: dId,
            bounds: op.payload?.bounds || { xMin: -3, xMax: 3, yMin: -3, yMax: 3 },
            primitives: [],
            primitiveOpMap: new Map(),
          };
          if (op.payload?.bounds) {
            existing.bounds = op.payload.bounds;
          }
          const incomingPrimitives = [
            ...(op.payload?.primitives || []),
            ...(op.payload?.extraPrimitives || []),
          ];
          for (const p of incomingPrimitives) {
            if (!existing.primitives.some((ep) => ep.semantic_id === p.semantic_id)) {
              existing.primitives.push(p);
            }
          }
          const targetIds =
            op.payload?.primitive_ids || incomingPrimitives.map((p) => p.semantic_id);
          targetIds.forEach((pid, idx) => {
            existing.primitiveOpMap.set(pid, {
              opId: op.op_id,
              orderIdx: idx,
              totalCount: Math.max(1, targetIds.length),
            });
          });
          if (op.payload?.svg && typeof op.payload.svg === 'string') {
            existing.rawSvg = op.payload.svg;
          }
          if (op.payload?.caption && typeof op.payload.caption === 'string') {
            existing.caption = op.payload.caption;
          }
          diagrams.set(dId, existing);

          if (!seenDiagramIds.has(dId)) {
            seenDiagramIds.add(dId);
            diagList.push({ diagramId: dId, firstOpId: op.op_id });
          }
        } else {
          writing.push({
            opId: op.op_id,
            semanticId: op.semantic_id,
            opType: op.op_type,
            payload: op.payload,
          });
        }
      }
    }

    return { writingItems: writing, diagramItems: diagList, diagramMap: diagrams };
  }, [page]);

  const pageStarted = useMemo(() => {
    for (const seg of page.segments || []) {
      for (const op of seg.operations || []) {
        if (opStates.get(op.op_id)?.visible) return true;
      }
    }
    return false;
  }, [page, opStates]);

  const hasDiagram = diagramItems.length > 0;
  const headingItem = writingItems.find((w) => w.opType === 'write_heading') || null;
  const bodyWritingItems = writingItems.filter((w) => w.opType !== 'write_heading');

  const renderDiagram = (item) => {
    const diag = diagramMap.get(item.diagramId);
    const firstState = opStates.get(item.firstOpId);
    if (!diag || !firstState?.visible) return null;

    const primitiveSchedule = new Map();
    diag.primitives.forEach((prim) => {
      const meta = diag.primitiveOpMap.get(prim.semantic_id);
      if (!meta) {
        primitiveSchedule.set(prim.semantic_id, {
          visible: firstState.visible,
          progress: firstState.progress,
        });
        return;
      }
      const opState = opStates.get(meta.opId) || { visible: false, progress: 0 };
      if (!opState.visible) {
        primitiveSchedule.set(prim.semantic_id, { visible: false, progress: 0 });
        return;
      }
      const slice = 1 / meta.totalCount;
      const start = meta.orderIdx * slice * 0.72;
      const span = Math.max(0.28, slice * 1.1);
      const localProgress = Math.max(0, Math.min(1, (opState.progress - start) / span));
      primitiveSchedule.set(prim.semantic_id, {
        visible: opState.progress >= start,
        progress: localProgress,
      });
    });

    return (
      <DiagramRenderer
        key={diag.diagramId}
        diagramId={diag.diagramId}
        bounds={diag.bounds}
        primitives={diag.primitives}
        primitiveSchedule={primitiveSchedule}
        rawSvg={diag.rawSvg}
        caption={diag.caption}
      />
    );
  };

  const renderWritingItem = (op) => {
    const state = opStates.get(op.opId) || {
      visible: false,
      progress: 0,
      isActive: false,
    };
    const overlays = overlaysByTarget.get(op.semanticId) || [];
    return (
      <WritingRenderer
        key={op.opId}
        op={op}
        state={state}
        overlays={overlays}
        onReplayStep={onReplayStep}
      />
    );
  };

  useEffect(() => {
    if (!isCurrentPage || playbackStatus !== 'playing' || !activeOpId) return;
    const container = sectionRef.current;
    if (!container) return;

    const activeOp = writingItems.find((w) => w.opId === activeOpId);
    if (!activeOp?.semanticId) return;

    const targetEl = container.querySelector(`[data-semantic-id="${activeOp.semanticId}"]`);
    if (!targetEl) return;

    const isInternallyScrollable = container.scrollHeight > container.clientHeight + 8;
    if (isInternallyScrollable) {
      const cRect = container.getBoundingClientRect();
      const tRect = targetEl.getBoundingClientRect();
      const bottomOverflow = tRect.bottom - (cRect.bottom - 56);
      const topOverflow = tRect.top - (cRect.top + 24);
      if (bottomOverflow > 0) {
        container.scrollBy({ top: bottomOverflow + 24, behavior: 'smooth' });
      } else if (topOverflow < 0) {
        container.scrollBy({ top: topOverflow - 16, behavior: 'smooth' });
      }
    } else if (typeof window !== 'undefined' && window.innerWidth < 640) {
      const tRect = targetEl.getBoundingClientRect();
      if (tRect.bottom > window.innerHeight - 80 || tRect.top < 64) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, [activeOpId, isCurrentPage, playbackStatus, writingItems]);

  return (
    <section
      ref={(el) => {
        sectionRef.current = el;
        registerPageRef?.(pageIndex, el);
      }}
      id={`notebook-page-${page.page_number}`}
      aria-label={`Page ${page.page_number}: ${page.title}`}
      className={`notebook-paper relative flex w-full shrink-0 flex-col rounded-xl px-5 py-5 transition-opacity duration-300
        sm:w-[92vw] sm:snap-center sm:min-h-[calc(100dvh-140px)] sm:max-h-[calc(100dvh-118px)] sm:overflow-y-auto sm:pl-20 sm:pr-8 sm:py-6
        lg:w-[min(92vw,1180px)] lg:h-[calc(100dvh-118px)] lg:px-10 lg:pl-20 ${
          isCurrentPage ? 'ring-1 ring-amber-900/20 dark:ring-amber-500/25' : ''
        } ${pageStarted ? 'opacity-100' : 'opacity-45'}`}
    >
      {/* Page Header Strip */}
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-stone-500 dark:text-[#B5A495] font-ui">
        <span>Page {page.page_number}</span>
        {page.stage_goal && (
          <span className="hidden truncate pl-4 text-stone-400 dark:text-[#8E7D6F] sm:inline">{page.stage_goal}</span>
        )}
      </div>

      {!pageStarted && (
        <div className="flex flex-1 items-center justify-center py-10 text-center font-handwriting text-xl text-stone-400 dark:text-[#8E7D6F]">
          Page {page.page_number}: {page.title} (upcoming)
        </div>
      )}

      {pageStarted && (
        <div className="flex flex-1 flex-col justify-center">
          {/* Heading spans cleanly across full page width */}
          {headingItem && renderWritingItem(headingItem)}

          {hasDiagram ? (
            /* 2-column horizontal spread on desktop, stacked on mobile & portrait tablet */
            <div className="grid flex-1 grid-cols-1 items-center gap-4 lg:grid-cols-[1.02fr_1fr] lg:gap-7">
              <div className="flex flex-col justify-center">
                {bodyWritingItems.map(renderWritingItem)}
              </div>
              <div className="flex w-full items-center justify-center">
                {diagramItems.map(renderDiagram)}
              </div>
            </div>
          ) : (
            /* Balanced landscape single/wide layout when no diagram is present */
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center">
              {bodyWritingItems.map(renderWritingItem)}
            </div>
          )}
        </div>
      )}
    </section>
  );
});
