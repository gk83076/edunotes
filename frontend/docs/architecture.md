# EduNotes Frontend Architecture

## Design Principles
- **Pure JavaScript (`.js` / `.jsx`)**: No TypeScript.
- **Deterministic Visual Rendering**: All math equations use KaTeX and all diagrams use SVG + Rough.js—zero generative image/video models.
- **Audio-Locked Timeline**: Visual animations lock onto the active `<audio>` segment clock when Kokoro audio plays, with seamless fallback to `requestAnimationFrame` delta timing.

## Core Subsystems

```
Zustand Stores (notebookStore + playbackStore)
        │
        ▼
TimelineController ──► AudioController (Single persistent <audio> + Blob prefetch)
        │
        ├──► AnimationEngine (rAF loop, speed scaling, StrictMode-safe callbacks)
        │
        ├──► NotebookEngine  (Horizontal desktop/tablet snap, vertical mobile,
        │                     3-second away-from-active-page manual scroll pause)
        │
        └──► AttentionController (ResizeObserver + DOM/SVG path coordinate resolver)
                ├── HandPointer
                ├── DrawingPen
                ├── Spotlight
                └── ArrowRenderer
```

## Responsive Layout Rules
- **Desktop (`>= 1024px`)**: Horizontal landscape notebook pages sized to fit one complete page per screen (`min(92vw, 1180px)` × `calc(100dvh - 118px)`), switching automatically to a 2-column side-by-side spread when diagrams are present.
- **Tablet (`640px – 1023px`)**: Horizontal snap-aligned pages adapted to tablet dimensions.
- **Mobile (`< 640px`)**: Full-width vertically stacked pages.

## Multi-Page PDF Notes Export
- `PdfExportSheet` renders all pages offscreen in `completed_notes` mode (with UI replay/bookmark controls hidden) and `PdfExporter` captures each page at 2x scale via `modern-screenshot` onto landscape A4 pages using `jsPDF`.
