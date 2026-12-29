# EduNotes Frontend

Interactive React + Vite + JavaScript mathematics teaching notebook featuring progressive writing, KaTeX typesetting, deterministic SVG + Rough.js geometric diagrams, semantic visual attention gestures, Kokoro Bella (`af_bella`) audio synchronization, and multi-page PDF notes export.

## Documentation
- [Frontend Architecture & Engines](docs/architecture.md)
- [Components & Visual Operation Reference](docs/components.md)

## Setup
```powershell
npm install
Copy-Item .env.example .env
```

### Run Development Server
```powershell
npm run dev -- --host 0.0.0.0 --port 5173
```
Open `http://localhost:5173`.

### Run Unit Tests & Production Build
```powershell
npm test
npm run build
```

## Keyboard Shortcuts (Learning Session)
- `Space`: Play / Pause
- `ArrowLeft` / `ArrowRight`: Previous / Next page
- `H`: Hide / Show playback controls
