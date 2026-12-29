export const PAGE_TRANSITION_PAUSE_MS = 650;

export const OVERLAY_OP_TYPES = new Set([
  'highlight_equation',
  'underline_expression',
  'circle_value',
  'connect_arrow',
]);

/**
 * Compiles a structured notebook JSON into a flat, seekable timeline with exact
 * start/end timestamps for pages, narration segments, visual operations, and attention cues.
 */
export function compileNotebookTimeline(notebook) {
  if (!notebook || !Array.isArray(notebook.pages)) {
    return {
      totalDurationMs: 0,
      pages: [],
      segments: [],
      operations: [],
      cues: [],
      opById: new Map(),
      opBySemanticId: new Map(),
      segmentById: new Map(),
    };
  }

  let cursorMs = 0;
  const compiledPages = [];
  const compiledSegments = [];
  const compiledOperations = [];
  const compiledCues = [];
  const opById = new Map();
  const opBySemanticId = new Map();
  const segmentById = new Map();

  notebook.pages.forEach((page, pageIndex) => {
    const pageStartMs = cursorMs;
    const segments = page.segments || [];

    segments.forEach((segment, segmentIndex) => {
      const segStartMs = cursorMs;
      const ops = segment.operations || [];
      let maxOpEndOffset = 0;

      ops.forEach((op) => {
        const startOffset = Math.max(0, op.start_offset_ms || 0);
        const duration = Math.max(200, op.duration_ms || 1000);
        maxOpEndOffset = Math.max(maxOpEndOffset, startOffset + duration);
      });

      const segDuration = Math.max(
        segment.audio_duration_ms || 0,
        maxOpEndOffset,
        1400,
      );
      const segEndMs = segStartMs + segDuration;

      const compiledSeg = {
        segmentId: segment.segment_id,
        pageIndex,
        pageId: page.page_id,
        segmentIndex,
        narrationText: segment.narration_text || '',
        audioUrl: segment.audio_url || null,
        startMs: segStartMs,
        endMs: segEndMs,
        durationMs: segDuration,
      };
      compiledSegments.push(compiledSeg);
      segmentById.set(compiledSeg.segmentId, compiledSeg);

      ops.forEach((op) => {
        const opStartMs = segStartMs + Math.max(0, op.start_offset_ms || 0);
        const opDurationMs = Math.max(200, op.duration_ms || 1000);
        const opEndMs = Math.min(segEndMs, opStartMs + opDurationMs);

        const compiledOp = {
          opId: op.op_id,
          semanticId: op.semantic_id,
          opType: op.op_type,
          isOverlay: OVERLAY_OP_TYPES.has(op.op_type),
          payload: op.payload || {},
          pageIndex,
          pageId: page.page_id,
          segmentId: segment.segment_id,
          startMs: opStartMs,
          endMs: opEndMs,
          durationMs: Math.max(1, opEndMs - opStartMs),
        };
        compiledOperations.push(compiledOp);
        opById.set(compiledOp.opId, compiledOp);
        if (compiledOp.semanticId && !compiledOp.isOverlay) {
          opBySemanticId.set(compiledOp.semanticId, compiledOp);
        }
      });

      (segment.attention_cues || []).forEach((cue) => {
        const cueStartMs = segStartMs + Math.max(0, cue.start_offset_ms || 0);
        const cueDurationMs = Math.max(250, cue.duration_ms || 1200);
        const cueEndMs = Math.min(segEndMs, cueStartMs + cueDurationMs);
        compiledCues.push({
          cueId: cue.cue_id,
          gesture: cue.gesture,
          targetId: cue.target_id,
          secondaryTargetId: cue.secondary_target_id || null,
          label: cue.label || null,
          pageIndex,
          segmentId: segment.segment_id,
          startMs: cueStartMs,
          endMs: cueEndMs,
          durationMs: Math.max(1, cueEndMs - cueStartMs),
        });
      });

      cursorMs = segEndMs;
    });

    const pageEndMs = cursorMs;
    compiledPages.push({
      pageIndex,
      pageId: page.page_id,
      title: page.title,
      stageGoal: page.stage_goal,
      startMs: pageStartMs,
      endMs: pageEndMs,
    });

    if (pageIndex < notebook.pages.length - 1) {
      cursorMs += PAGE_TRANSITION_PAUSE_MS;
    }
  });

  return {
    totalDurationMs: cursorMs,
    pages: compiledPages,
    segments: compiledSegments,
    operations: compiledOperations,
    cues: compiledCues,
    opById,
    opBySemanticId,
    segmentById,
  };
}

/**
 * Evaluates exact operation progress, active segment, active page, and attention cues
 * at a given timeline timestamp `currentTimeMs`.
 */
export function evaluateTimelineAt(timeline, currentTimeMs, viewMode = 'animated') {
  if (!timeline || timeline.pages.length === 0) {
    return {
      pageIndex: 0,
      activeSegment: null,
      activeOpId: null,
      activeCues: [],
      opStates: new Map(),
      overlaysByTarget: new Map(),
    };
  }

  const isCompletedNotes = viewMode === 'completed_notes';
  const t = isCompletedNotes
    ? timeline.totalDurationMs
    : Math.max(0, Math.min(currentTimeMs, timeline.totalDurationMs));

  let pageIndex = 0;
  for (let i = 0; i < timeline.pages.length; i += 1) {
    if (t >= timeline.pages[i].startMs) {
      pageIndex = i;
    } else {
      break;
    }
  }

  const activeSegment =
    !isCompletedNotes &&
    timeline.segments.find((seg) => t >= seg.startMs && t < seg.endMs) || null;

  const opStates = new Map();
  const overlaysByTarget = new Map();
  let activeOpId = null;

  for (const op of timeline.operations) {
    const visible = isCompletedNotes || t >= op.startMs;
    const progress = isCompletedNotes
      ? 1
      : !visible
        ? 0
        : Math.max(0, Math.min(1, (t - op.startMs) / op.durationMs));
    const isActive = !isCompletedNotes && t >= op.startMs && t < op.endMs;

    if (isActive && !op.isOverlay) {
      activeOpId = op.opId;
    }

    const state = {
      visible,
      progress,
      isActive,
      completed: progress >= 1,
    };
    opStates.set(op.opId, state);

    if (op.isOverlay && visible) {
      const targetId = op.payload?.target_id || op.semanticId;
      if (targetId) {
        const list = overlaysByTarget.get(targetId) || [];
        list.push({ op, state });
        overlaysByTarget.set(targetId, list);
      }
    }
  }

  const activeCues = isCompletedNotes
    ? []
    : timeline.cues
        .filter((cue) => t >= cue.startMs && t < cue.endMs)
        .map((cue) => ({
          ...cue,
          progress: Math.max(0, Math.min(1, (t - cue.startMs) / cue.durationMs)),
        }));

  return {
    pageIndex,
    activeSegment,
    activeOpId,
    activeCues,
    opStates,
    overlaysByTarget,
  };
}

export function formatTimeMs(ms) {
  const totalSeconds = Math.max(0, Math.floor((ms || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
