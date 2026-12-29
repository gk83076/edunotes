import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { evaluateTimelineAt } from '../../engine/TimelineEngine.js';
import { useNotebookStore } from '../../store/notebookStore.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { ArrowRenderer } from './ArrowRenderer.jsx';
import { DrawingPen } from './DrawingPen.jsx';
import { HandPointer } from './HandPointer.jsx';
import { Spotlight } from './Spotlight.jsx';

/**
 * Resolves a DOM or SVG element's bounding rect relative to the overlay container.
 */
function getRelativeRect(el, overlayRect) {
  if (!el || !overlayRect) return null;
  const r = el.getBoundingClientRect();
  return {
    x: r.left - overlayRect.left,
    y: r.top - overlayRect.top,
    width: r.width,
    height: r.height,
  };
}

/**
 * Samples an exact point along an SVG path element (e.g. a Rough.js circle or chord)
 * in overlay-relative coordinates, falling back to perimeter interpolation when needed.
 */
function sampleTargetPathPoint(el, progress, overlayRect) {
  if (!el || !overlayRect) return null;
  const pathEl = el.tagName?.toLowerCase() === 'path' ? el : el.querySelector?.('path');

  if (pathEl && typeof pathEl.getTotalLength === 'function' && typeof pathEl.getScreenCTM === 'function') {
    const total = pathEl.getTotalLength();
    const ctm = pathEl.getScreenCTM();
    if (total > 0 && ctm) {
      const pt = pathEl.getPointAtLength(total * Math.max(0, Math.min(1, progress)));
      const screenX = pt.x * ctm.a + pt.y * ctm.c + ctm.e;
      const screenY = pt.x * ctm.b + pt.y * ctm.d + ctm.f;
      return {
        x: screenX - overlayRect.left,
        y: screenY - overlayRect.top,
        pathEl,
      };
    }
  }

  const rect = getRelativeRect(el, overlayRect);
  if (!rect) return null;
  return {
    x: rect.x + rect.width * progress,
    y: rect.y + rect.height * 0.5,
    pathEl: null,
  };
}

/**
 * AttentionController guides the student's eyes across equations, annotations,
 * and SVG diagrams using semantic IDs (never hardcoded screen coordinates).
 */
export function AttentionController({ timeline }) {
  const overlayRef = useRef(null);
  const [overlaySize, setOverlaySize] = useState({ width: 0, height: 0 });

  const viewMode = useNotebookStore((s) => s.viewMode);
  const getSemanticElement = useNotebookStore((s) => s.getSemanticElement);
  const currentTimeMs = usePlaybackStore((s) => s.currentTimeMs);

  const snapshot = useMemo(
    () => evaluateTimelineAt(timeline, currentTimeMs, viewMode),
    [timeline, currentTimeMs, viewMode],
  );

  useLayoutEffect(() => {
    const el = overlayRef.current;
    if (!el) return undefined;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setOverlaySize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height },
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener('resize', updateSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  const overlayRect = overlayRef.current?.getBoundingClientRect() || null;

  // Trigger one post-mount measurement whenever the set of active cues or ops changes
  const activeCueKey = snapshot.activeCues.map((c) => c.cueId).join('|');
  const [, setMeasureVersion] = useState(0);
  useEffect(() => {
    setMeasureVersion((n) => n + 1);
  }, [activeCueKey, viewMode]);

  // Determine active gestures from timeline cues
  const pointCue = snapshot.activeCues.find((c) => c.gesture === 'point_at') || null;
  const traceCue = snapshot.activeCues.find((c) => c.gesture === 'trace_path') || null;
  const spotlightCue = snapshot.activeCues.find((c) => c.gesture === 'spotlight') || null;
  const traceHighlightCue =
    snapshot.activeCues.find((c) => c.gesture === 'trace_highlight') || null;

  // HandPointer coordinates
  let handState = { visible: false, x: null, y: null, angleDeg: -22, label: null };
  if (pointCue && overlayRect) {
    const el = getSemanticElement(pointCue.targetId);
    const rect = getRelativeRect(el, overlayRect);
    if (rect) {
      const isSmallPoint = rect.width < 60 && rect.height < 60;
      handState = {
        visible: true,
        x: isSmallPoint
          ? rect.x + rect.width * 0.65
          : rect.x + Math.min(rect.width * 0.85, rect.width - 16),
        y: isSmallPoint ? rect.y + rect.height * 0.65 : rect.y + rect.height * 0.55,
        angleDeg: isSmallPoint ? -15 : -24,
        label: pointCue.label,
      };
    }
  }

  // DrawingPen coordinates
  let penState = { visible: false, x: null, y: null };
  if (traceCue && overlayRect) {
    const el = getSemanticElement(traceCue.targetId);
    const sample = sampleTargetPathPoint(el, traceCue.progress, overlayRect);
    if (sample) {
      penState = { visible: true, x: sample.x, y: sample.y };
    }
  }

  // Spotlight target rect
  let spotlightRect = null;
  if (spotlightCue && overlayRect) {
    const el = getSemanticElement(spotlightCue.targetId);
    spotlightRect = getRelativeRect(el, overlayRect);
  }

  // Progressive trace_highlight path (follows actual SVG path if available, else rect)
  let traceHighlightPathD = null;
  let traceHighlightRect = null;
  if (traceHighlightCue && overlayRect) {
    const el = getSemanticElement(traceHighlightCue.targetId);
    const pathEl = el?.tagName?.toLowerCase() === 'path' ? el : el?.querySelector?.('path');
    if (pathEl && typeof pathEl.getTotalLength === 'function' && typeof pathEl.getScreenCTM === 'function') {
      const total = pathEl.getTotalLength();
      const ctm = pathEl.getScreenCTM();
      if (total > 0 && ctm) {
        const steps = 16;
        const pts = [];
        for (let i = 0; i <= steps; i += 1) {
          const pt = pathEl.getPointAtLength((total * i) / steps);
          pts.push({
            x: pt.x * ctm.a + pt.y * ctm.c + ctm.e - overlayRect.left,
            y: pt.x * ctm.b + pt.y * ctm.d + ctm.f - overlayRect.top,
          });
        }
        traceHighlightPathD = pts
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ');
      }
    }
    if (!traceHighlightPathD) {
      traceHighlightRect = getRelativeRect(el, overlayRect);
    }
  }

  // Collect connect_arrow visual operations + connect_arrow attention cues
  const arrows = [];
  if (overlayRect && timeline) {
    for (const op of timeline.operations) {
      if (op.opType !== 'connect_arrow') continue;
      const st = snapshot.opStates.get(op.opId);
      if (!st?.visible) continue;
      const fromEl = getSemanticElement(op.payload?.from_id);
      const toEl = getSemanticElement(op.payload?.to_id);
      const fromRect = getRelativeRect(fromEl, overlayRect);
      const toRect = getRelativeRect(toEl, overlayRect);
      if (fromRect && toRect) {
        arrows.push({
          id: op.opId,
          fromPoint: { x: fromRect.x + fromRect.width - 12, y: fromRect.y + fromRect.height * 0.5 },
          toPoint: { x: toRect.x + toRect.width - 12, y: toRect.y + toRect.height * 0.5 },
          variant: op.payload?.variant || 'curved',
          color: op.payload?.color || 'blue',
          label: op.payload?.label || '',
          progress: st.progress,
        });
      }
    }

    for (const cue of snapshot.activeCues) {
      if (cue.gesture !== 'connect_arrow' || !cue.secondaryTargetId) continue;
      const fromRect = getRelativeRect(getSemanticElement(cue.targetId), overlayRect);
      const toRect = getRelativeRect(getSemanticElement(cue.secondaryTargetId), overlayRect);
      if (fromRect && toRect) {
        arrows.push({
          id: cue.cueId,
          fromPoint: { x: fromRect.x + fromRect.width * 0.5, y: fromRect.y + fromRect.height * 0.5 },
          toPoint: { x: toRect.x + toRect.width * 0.5, y: toRect.y + toRect.height * 0.5 },
          variant: 'curved',
          color: 'amber',
          label: cue.label || '',
          progress: cue.progress,
        });
      }
    }
  }

  return (
    <div
      ref={overlayRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    >
      <Spotlight
        visible={Boolean(spotlightRect)}
        rect={spotlightRect}
        containerWidth={overlaySize.width}
        containerHeight={overlaySize.height}
      />

      {traceHighlightPathD && traceHighlightCue && overlaySize.width > 0 && (
        <svg
          width={overlaySize.width}
          height={overlaySize.height}
          className="pointer-events-none absolute inset-0 z-20 overflow-visible"
        >
          <path
            d={traceHighlightPathD}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="8"
            strokeLinecap="round"
            strokeOpacity="0.48"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={Math.max(0, (1 - traceHighlightCue.progress) * 100)}
          />
        </svg>
      )}

      {traceHighlightRect && traceHighlightCue && (
        <div
          className="pointer-events-none absolute rounded-lg border-2 border-amber-500 bg-amber-300/20 shadow-sm transition-all"
          style={{
            left: traceHighlightRect.x - 6,
            top: traceHighlightRect.y - 6,
            width: traceHighlightRect.width + 12,
            height: traceHighlightRect.height + 12,
            opacity: Math.sin(traceHighlightCue.progress * Math.PI),
          }}
        />
      )}

      <ArrowRenderer
        arrows={arrows}
        containerWidth={overlaySize.width}
        containerHeight={overlaySize.height}
      />

      <DrawingPen
        visible={penState.visible}
        x={penState.x}
        y={penState.y}
      />

      <HandPointer
        visible={handState.visible}
        x={handState.x}
        y={handState.y}
        angleDeg={handState.angleDeg}
        label={handState.label}
      />
    </div>
  );
}
