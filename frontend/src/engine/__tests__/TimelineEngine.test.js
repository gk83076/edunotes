import { describe, expect, it } from 'vitest';
import { SAMPLE_NOTEBOOK } from '../../data/sampleNotebook.js';
import {
  compileNotebookTimeline,
  evaluateTimelineAt,
  PAGE_TRANSITION_PAUSE_MS,
} from '../TimelineEngine.js';

describe('TimelineEngine', () => {
  it('compiles all 7 pages of SAMPLE_NOTEBOOK with positive monotonic durations', () => {
    const timeline = compileNotebookTimeline(SAMPLE_NOTEBOOK);
    expect(timeline.pages).toHaveLength(7);
    expect(timeline.totalDurationMs).toBeGreaterThan(30000);

    for (let i = 1; i < timeline.pages.length; i += 1) {
      expect(timeline.pages[i].startMs).toBe(
        timeline.pages[i - 1].endMs + PAGE_TRANSITION_PAUSE_MS,
      );
    }
  });

  it('evaluates progressive operation states and switches to full completion in completed_notes mode', () => {
    const timeline = compileNotebookTimeline(SAMPLE_NOTEBOOK);

    const startSnap = evaluateTimelineAt(timeline, 0, 'animated');
    expect(startSnap.pageIndex).toBe(0);
    expect(startSnap.opStates.get('p1_op1').visible).toBe(true);
    expect(startSnap.opStates.get('p1_op1').progress).toBe(0);
    expect(startSnap.opStates.get('p6_op5').visible).toBe(false);

    const midSnap = evaluateTimelineAt(timeline, timeline.pages[3].startMs + 500, 'animated');
    expect(midSnap.pageIndex).toBe(3);

    const notesSnap = evaluateTimelineAt(timeline, 0, 'completed_notes');
    expect(notesSnap.opStates.get('p6_op5').visible).toBe(true);
    expect(notesSnap.opStates.get('p6_op5').progress).toBe(1);
  });
});
