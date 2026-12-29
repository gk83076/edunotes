// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_NOTEBOOK } from '../../data/sampleNotebook.js';
import { compileNotebookTimeline } from '../../engine/TimelineEngine.js';
import { useNotebookStore } from '../../store/notebookStore.js';
import { usePlaybackStore } from '../../store/playbackStore.js';
import { PageNavigation } from '../notebook/PageNavigation.jsx';
import { PlaybackController } from '../player/PlaybackController.jsx';
import { DiagramRenderer } from '../writing/DiagramRenderer.jsx';
import { WritingRenderer } from '../writing/WritingRenderer.jsx';

describe('Notebook UI, 0.5x-2x PlaybackController, Writing, Equation, and Diagrams', () => {
  beforeEach(() => {
    useNotebookStore.getState().setNotebook(SAMPLE_NOTEBOOK);
    usePlaybackStore.getState().resetPlayback();
    usePlaybackStore.getState().setTotalDurationMs(60000);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders speed controls from 0.5x to 2x and triggers playback & hide toggles', () => {
    const mockController = {
      togglePlayPause: vi.fn(),
      nextPage: vi.fn(),
      prevPage: vi.fn(),
      seek: vi.fn(),
      setPlaybackRate: vi.fn(),
      resumeFromSaved: vi.fn(),
    };
    const timeline = compileNotebookTimeline(SAMPLE_NOTEBOOK);

    render(<PlaybackController timeline={timeline} timelineController={mockController} />);

    const select = screen.getByRole('combobox', { name: /Playback speed/i });
    const optionValues = Array.from(select.querySelectorAll('option')).map((o) => o.value);
    expect(optionValues).toEqual(['0.5', '0.75', '1', '1.25', '1.5', '1.75', '2']);

    fireEvent.change(select, { target: { value: '0.5' } });
    expect(mockController.setPlaybackRate).toHaveBeenCalledWith(0.5);

    fireEvent.change(select, { target: { value: '2' } });
    expect(mockController.setPlaybackRate).toHaveBeenCalledWith(2);

    // Pause/Play & Hide controls pill
    fireEvent.click(screen.getByRole('button', { name: /^Play$/i }));
    expect(mockController.togglePlayPause).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Hide playback controls/i }));
    expect(screen.getByRole('button', { name: /Show playback controls/i })).toBeInTheDocument();

    // Scroll Resume pill shows when autoScrollPausedByUser is true
    act(() => {
      usePlaybackStore.getState().setAutoScrollPausedByUser(true, 4500);
    });
    fireEvent.click(screen.getByRole('button', { name: /^Resume$/i }));
    expect(mockController.resumeFromSaved).toHaveBeenCalledTimes(1);
  });

  it('renders WritingRenderer, EquationRenderer bookmarks/replay, TOC PageNavigation, and SVG Diagrams', () => {
    const onReplay = vi.fn();
    const opHeading = {
      opId: 'op_h1',
      semanticId: 'sem_h1',
      opType: 'write_heading',
      payload: { text: '1. Understanding the Circle', pageBadge: 'Stage 1 of 7' },
    };
    const opEq = {
      opId: 'op_eq1',
      semanticId: 'sem_eq1',
      opType: 'render_equation',
      payload: { latex: 'x^2 + y^2 = 4', label: 'Circle Equation', tone: 'blue' },
    };
    const visibleState = { visible: true, progress: 1, isActive: false, completed: true };

    const { container: writeContainer } = render(
      <div>
        <WritingRenderer op={opHeading} state={visibleState} onReplayStep={onReplay} />
        <WritingRenderer op={opEq} state={visibleState} onReplayStep={onReplay} />
      </div>,
    );

    expect(screen.getByText('1. Understanding the Circle')).toBeInTheDocument();
    expect(screen.getByText('Circle Equation')).toBeInTheDocument();

    // Click equation to replay step
    fireEvent.click(screen.getByTitle(/Click equation to replay its explanation/i));
    expect(onReplay).toHaveBeenCalledWith('op_eq1');

    // Toggle bookmark on equation
    fireEvent.click(writeContainer.querySelector('[aria-label="Bookmark this derivation"]'));
    expect(useNotebookStore.getState().bookmarkedStepIds).toContain('op_eq1');

    // Deterministic diagram renders semantic SVG primitives
    const diagPrims = [
      { semantic_id: 'd_axes', kind: 'axes', params: { step: 1 } },
      { semantic_id: 'd_circle', kind: 'circle', color: 'primary', params: { cx: 0, cy: 0, r: 2 } },
      { semantic_id: 'd_pt', kind: 'point', color: 'blue', params: { x: 0, y: 0, label: 'O(0,0)' } },
    ];
    const { container: diagContainer } = render(
      <DiagramRenderer
        diagramId="diag_test"
        bounds={{ xMin: -3, xMax: 3, yMin: -3, yMax: 3 }}
        primitives={diagPrims}
        primitiveSchedule={
          new Map(diagPrims.map((p) => [p.semantic_id, { visible: true, progress: 1, highlighted: false }]))
        }
      />,
    );
    expect(diagContainer.querySelector('[data-semantic-id="d_circle"]')).toBeTruthy();
    expect(diagContainer.querySelector('[data-semantic-id="d_pt"]')).toBeTruthy();

    // PageNavigation TOC drawer renders 7 pages and navigates cleanly
    const onSelectPage = vi.fn();
    const onClose = vi.fn();
    render(
      <PageNavigation
        isOpen={true}
        onClose={onClose}
        onSelectPage={onSelectPage}
        onReplayStep={onReplay}
      />,
    );
    expect(screen.getByText(/Pages \(7\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Page 3'));
    expect(onSelectPage).toHaveBeenCalledWith(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
