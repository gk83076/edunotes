"""Quick benchmark script to measure real EduNotes metrics."""

import json
import sqlite3
from pathlib import Path
from app.schemas.notebook import NotebookPage, StructuredNotebook


def approx_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def main() -> None:
    # 1. Schema size: Full StructuredNotebook vs single NotebookPage (per-page streaming)
    full_schema = json.dumps(StructuredNotebook.model_json_schema())
    page_schema = json.dumps(NotebookPage.model_json_schema())
    schema_reduction = (1 - len(page_schema) / len(full_schema)) * 100

    # 2. Diagram payload: nested diagram_elements vs direct <svg>
    nested_diagram = json.dumps([
        {"id": "circle_O", "type": "circle", "cx": 0, "cy": 0, "r": 2, "label": "x^2+y^2=4"},
        {"id": "point_A", "type": "point", "x": 1, "y": 0, "label": "A(1,0)"},
        {"id": "point_B", "type": "point", "x": 0, "y": 1, "label": "B(0,1)"},
        {"id": "segment_AB", "type": "segment", "x1": 1, "y1": 0, "x2": 0, "y2": 1, "label": "AB"},
    ])
    direct_svg = (
        '<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg">'
        '<circle id="circle_O" cx="200" cy="150" r="80" fill="none" stroke="#1e293b"/>'
        '<line id="segment_AB" x1="240" y1="150" x2="200" y2="110" stroke="#2563eb"/>'
        '<circle id="point_A" cx="240" cy="150" r="4"/><circle id="point_B" cx="200" cy="110" r="4"/>'
        '</svg>'
    )
    diag_reduction = (1 - len(direct_svg) / len(nested_diagram)) * 100

    print("=== Schema & Payload Metrics ===")
    print(f"Full Notebook Schema: {len(full_schema)} chars (~{approx_tokens(full_schema)} tokens)")
    print(f"Single Page Schema:   {len(page_schema)} chars (~{approx_tokens(page_schema)} tokens)")
    print(f"Per-Page Schema Reduction: {schema_reduction:.1f}%")
    print(f"Nested diagram_elements: {len(nested_diagram)} chars (~{approx_tokens(nested_diagram)} tokens)")
    print(f"Direct SVG payload:      {len(direct_svg)} chars (~{approx_tokens(direct_svg)} tokens)")
    print(f"Diagram Payload Reduction: {diag_reduction:.1f}%")

    # 3. Database metrics
    db_path = Path("edunotes_dev.db")
    if db_path.exists():
        conn = sqlite3.connect(db_path)
        rows = conn.execute("SELECT notebook_json, total_duration_ms FROM notebooks").fetchall()
        if rows:
            pages_counts = []
            seg_counts = []
            durations = []
            sizes = []
            for nb_json, dur in rows:
                nb = json.loads(nb_json)
                pages = nb.get("pages", [])
                pages_counts.append(len(pages))
                seg_counts.append(sum(len(p.get("segments", [])) for p in pages))
                durations.append(dur or 0)
                sizes.append(len(nb_json))
            print("\n=== Generated Notebooks (edunotes_dev.db) ===")
            print(f"Total notebooks:       {len(rows)}")
            print(f"Avg pages/notebook:    {sum(pages_counts)/len(rows):.1f}")
            print(f"Avg segments/notebook: {sum(seg_counts)/len(rows):.1f}")
            print(f"Avg audio duration:    {sum(durations)/len(rows)/1000:.1f}s")
            print(f"Avg JSON size:         {sum(sizes)/len(rows)/1024:.1f} KB")


if __name__ == "__main__":
    main()
