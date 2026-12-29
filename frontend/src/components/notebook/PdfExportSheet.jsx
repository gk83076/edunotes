import React, { useEffect, useMemo, useRef } from 'react';
import { evaluateTimelineAt } from '../../engine/TimelineEngine.js';
import { exportNotebookPagesToPdf } from '../../engine/PdfExporter.js';
import { DiagramRenderer } from '../writing/DiagramRenderer.jsx';
import { WritingRenderer } from '../writing/WritingRenderer.jsx';
import { OVERLAY_OP_TYPES } from '../../engine/TimelineEngine.js';

/**
 * Offscreen print-ready renderer that mounts all notebook pages in completed_notes
 * mode so every equation, Rough.js diagram, highlight, and final answer is captured
 * cleanly into a multi-page PDF regardless of current playback position.
 */
export function PdfExportSheet({ notebook, timeline, onProgress, onComplete, onError }) {
  const pageRefs = useRef([]);
  const hasStartedRef = useRef(false);
  const callbacksRef = useRef({ onProgress, onComplete, onError });
  callbacksRef.current = { onProgress, onComplete, onError };

  const completedSnapshot = useMemo(
    () => evaluateTimelineAt(timeline, timeline?.totalDurationMs || 0, 'completed_notes'),
    [timeline],
  );

  useEffect(() => {
    if (hasStartedRef.current) return undefined;
    hasStartedRef.current = true;
    let cancelled = false;

    const runExport = async () => {
      try {
        // Wait two frames so KaTeX and Rough.js SVG paths finish committing
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (cancelled) return;

        const elements = pageRefs.current.filter(Boolean);
        const safeId = (notebook?.notebook_id || 'edunotes').replace(/[^a-zA-Z0-9_-]/g, '_');
        await exportNotebookPagesToPdf({
          pageElements: elements,
          filename: `${safeId}-notes.pdf`,
          onProgress: (prog) => callbacksRef.current.onProgress?.(prog),
        });
        if (!cancelled) callbacksRef.current.onComplete?.();
      } catch (err) {
        if (!cancelled) callbacksRef.current.onError?.(err);
      }
    };

    runExport();
    return () => {
      cancelled = true;
      // Allow re-run only if React StrictMode simulates unmount before export finished
      hasStartedRef.current = false;
    };
  }, [notebook, timeline]);

  if (!notebook) return null;

  return (
    <div
      data-pdf-root="true"
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        width: '1060px',
        opacity: 0.001,
        pointerEvents: 'none',
        zIndex: -1,
      }}
    >
      {notebook.pages.map((page, idx) => (
        <PdfPageCard
          key={page.page_id}
          refCb={(el) => {
            pageRefs.current[idx] = el;
          }}
          page={page}
          question={idx === 0 ? notebook.question : null}
          snapshot={completedSnapshot}
        />
      ))}
    </div>
  );
}

function PdfPageCard({ refCb, page, question, snapshot }) {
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
          };
          if (op.payload?.bounds) existing.bounds = op.payload.bounds;
          const incoming = [
            ...(op.payload?.primitives || []),
            ...(op.payload?.extraPrimitives || []),
          ];
          for (const p of incoming) {
            if (!existing.primitives.some((ep) => ep.semantic_id === p.semantic_id)) {
              existing.primitives.push(p);
            }
          }
          diagrams.set(dId, existing);
          if (!seenDiagramIds.has(dId)) {
            seenDiagramIds.add(dId);
            diagList.push({ diagramId: dId });
          }
        } else {
          writing.push({
            opId: `pdf_${op.op_id}`,
            semanticId: `pdf_${op.semantic_id}`,
            targetSemanticId: op.semantic_id,
            opType: op.op_type,
            payload: op.payload,
          });
        }
      }
    }

    return { writingItems: writing, diagramItems: diagList, diagramMap: diagrams };
  }, [page]);

  const hasDiagram = diagramItems.length > 0;
  const headingItem = writingItems.find((w) => w.opType === 'write_heading') || null;
  const bodyItems = writingItems.filter((w) => w.opType !== 'write_heading');

  const fullState = { visible: true, progress: 1, isActive: false, completed: true };

  return (
    <div
      ref={refCb}
      data-pdf-page={page.page_number}
      className="notebook-paper mb-6 flex min-h-[660px] w-[1060px] flex-col rounded-xl px-10 py-7 pl-20"
    >
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-stone-500 font-ui">
        <span>EduNotes • Page {page.page_number}</span>
        {page.stage_goal && <span className="text-stone-400">{page.stage_goal}</span>}
      </div>

      {question && (
        <div className="mb-3 rounded-lg border border-amber-900/15 bg-white/75 px-4 py-2.5">
          <span className="mr-2 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-amber-900 font-ui">
            Problem
          </span>
          <span className="font-handwriting text-lg text-stone-900">{question}</span>
        </div>
      )}

      {headingItem && (
        <WritingRenderer op={headingItem} state={fullState} overlays={[]} />
      )}

      {hasDiagram ? (
        <div className="grid flex-1 grid-cols-[1.02fr_1fr] items-center gap-7">
          <div className="flex flex-col justify-center">
            {bodyItems.map((op) => (
              <WritingRenderer
                key={op.opId}
                op={op}
                state={fullState}
                overlays={snapshot.overlaysByTarget.get(op.targetSemanticId) || []}
              />
            ))}
          </div>
          <div className="flex w-full items-center justify-center">
            {diagramItems.map((item) => {
              const diag = diagramMap.get(item.diagramId);
              const schedule = new Map(
                diag.primitives.map((p) => [p.semantic_id, { visible: true, progress: 1 }]),
              );
              return (
                <DiagramRenderer
                  key={diag.diagramId}
                  diagramId={`pdf_${diag.diagramId}`}
                  bounds={diag.bounds}
                  primitives={diag.primitives}
                  primitiveSchedule={schedule}
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center">
          {bodyItems.map((op) => (
            <WritingRenderer
              key={op.opId}
              op={op}
              state={fullState}
              overlays={snapshot.overlaysByTarget.get(op.targetSemanticId) || []}
            />
          ))}
        </div>
      )}
    </div>
  );
}
