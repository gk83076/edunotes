# Frontend Components & Visual Operations

## Directory Layout (`src/`)
- `api/client.js`: FastAPI client (`/api/health`, `/api/questions`, `/api/jobs/{id}`, `/api/notebooks/{id}/session`, `/api/sessions/{id}`).
- `components/notebook/`: `Notebook.jsx`, `NotebookPage.jsx`, `NotebookToolbar.jsx`, `PageNavigation.jsx`, `PdfExportSheet.jsx`.
- `components/writing/`: `WritingRenderer.jsx`, `EquationRenderer.jsx`, `DiagramRenderer.jsx`.
- `components/attention/`: `AttentionController.jsx`, `HandPointer.jsx`, `DrawingPen.jsx`, `Spotlight.jsx`, `ArrowRenderer.jsx`.
- `components/player/`: `PlaybackController.jsx`, `AudioController.js`, `TimelineController.js`.
- `engine/`: `AnimationEngine.js`, `TimelineEngine.js`, `DiagramEngine.js`, `NotebookEngine.js`, `PdfExporter.js`.
- `store/`: `notebookStore.js`, `playbackStore.js`.
- `data/`: `sampleNotebook.js`, `demoNotebooks.json` (23-segment English & Hinglish pre-synced Kokoro Bella lessons).

## Supported Visual Operations
1. `write_heading`: Progressive title reveal with hand-drawn underline.
2. `reveal_text`: Progressive ink sweep along ruled lines.
3. `render_equation`: KaTeX equation card with replay & bookmark controls.
4. `draw_diagram`: Progressive SVG + Rough.js primitive construction (`axes`, `circle`, `arc`, `curve`, `line`, `segment`, `chord`, `tangent`, `perpendicular`, `polygon`, `triangle`, `point`, `angle_marker`, `distance_marker`).
5. `highlight_equation`: Animated translucent marker sweep over a target `semantic_id`.
6. `underline_expression`: Animated Rough.js underline below a target `semantic_id`.
7. `circle_value`: Hand-drawn ellipse around a key result.
8. `connect_arrow`: Straight, curved, or double-headed arrow connecting two `semantic_id`s.
9. `callout_note`: Teacher observation / strategy / warning card.
10. `box_result`: Red-accented final answer box.
