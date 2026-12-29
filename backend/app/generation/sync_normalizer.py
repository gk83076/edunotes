import re
from typing import Dict, List, Set

from app.schemas.notebook import NarrationSegment, StructuredNotebook

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
ROMANIZED_HINDI_STOPWORDS: Set[str] = {
    "samajhna",
    "samajhte",
    "dekho",
    "dekhna",
    "dekhiye",
    "kyunki",
    "isliye",
    "yahan",
    "wahan",
    "pehle",
    "doosri",
    "sabse",
    "chaliye",
    "aaiye",
    "hamein",
    "karne",
    "karta",
    "karti",
    "banta",
    "milta",
    "milti",
    "nikalna",
    "nikalte",
    "guzarti",
    "seedha",
    "dhyan",
}

_WORD_RE = re.compile(r"[a-zA-Z0-9]+")


def _extract_keywords(text: str) -> Set[str]:
    words = {w.lower() for w in _WORD_RE.findall(text or "") if len(w) >= 3}
    return words


def find_written_hinglish_violations(notebook: StructuredNotebook) -> List[str]:
    """
    Verifies that every visible written element on the notebook page stays in English
    even when `notebook.language == 'hinglish'`.
    Returns a list of offending field descriptions (empty when compliant).
    """
    violations: List[str] = []

    def _scan(field_name: str, text: str) -> None:
        if not text:
            return
        if DEVANAGARI_RE.search(text):
            violations.append(f"{field_name}: contains Devanagari characters")
            return
        words = {w.lower() for w in _WORD_RE.findall(text)}
        hits = sorted(words & ROMANIZED_HINDI_STOPWORDS)
        if hits:
            violations.append(f"{field_name}: contains non-English Hinglish words ({', '.join(hits[:3])})")

    for page in notebook.pages:
        _scan(f"page[{page.page_number}].title", page.title)
        _scan(f"page[{page.page_number}].stage_goal", page.stage_goal)
        for seg in page.segments:
            for op in seg.operations:
                payload = op.payload or {}
                for key in ("text", "title", "label", "caption", "pageBadge"):
                    val = payload.get(key)
                    if isinstance(val, str):
                        _scan(f"{op.op_id}.{key}", val)
    return violations


def normalize_segment_timing(seg: NarrationSegment, target_duration_ms: int | None = None) -> None:
    """
    Ensures visual operations and attention cues inside a NarrationSegment stay cleanly
    distributed and tightly synchronized with the spoken narration duration.
    Mutates `seg` in place.
    """
    total_ms = max(500, int(target_duration_ms if target_duration_ms is not None else seg.audio_duration_ms))
    old_ms = max(500, int(seg.audio_duration_ms or total_ms))
    seg.audio_duration_ms = total_ms

    ops = seg.operations
    if not ops:
        for cue in seg.attention_cues:
            scale = total_ms / old_ms
            cue.start_offset_ms = max(0, min(total_ms - 250, int(round(cue.start_offset_ms * scale))))
            cue.duration_ms = max(250, min(total_ms - cue.start_offset_ms, int(round(cue.duration_ms * scale))))
        return

    # First check if operations were bunched together without realistic spacing
    max_raw_end = max((op.start_offset_ms + op.duration_ms for op in ops), default=0)
    needs_redistribution = len(ops) > 1 and max_raw_end <= int(old_ms * 0.45)

    if needs_redistribution:
        narration = seg.narration_text or ""
        narration_tokens = [m for m in _WORD_RE.finditer(narration)]
        n_ops = len(ops)
        slot_ms = max(300, total_ms // n_ops)
        op_anchor_map: Dict[str, int] = {}

        for idx, op in enumerate(ops):
            payload = op.payload or {}
            text_blob = " ".join(
                str(payload.get(k, "")) for k in ("text", "title", "label", "caption") if payload.get(k)
            )
            op_words = _extract_keywords(text_blob)
            matched_pos = None
            if op_words and narration_tokens:
                for tok in narration_tokens:
                    if tok.group(0).lower() in op_words:
                        matched_pos = tok.start() / max(1, len(narration))
                        break

            default_start = idx * slot_ms
            if matched_pos is not None:
                candidate = int(matched_pos * total_ms * 0.85)
                start_ms = max(0, min(total_ms - 300, (candidate + default_start) // 2))
            else:
                start_ms = max(0, min(total_ms - 300, default_start))

            op.start_offset_ms = start_ms
            next_budget = (
                max(300, int((total_ms - start_ms) * 0.85))
                if idx == n_ops - 1
                else max(300, min(slot_ms + 250, total_ms - start_ms))
            )
            op.duration_ms = next_budget
            op_anchor_map[op.semantic_id] = op.start_offset_ms
    else:
        ratio = total_ms / old_ms
        op_anchor_map = {}
        for op in ops:
            scaled_start = int(round(op.start_offset_ms * ratio))
            scaled_dur = int(round(op.duration_ms * ratio))
            scaled_start = max(0, min(total_ms - 250, scaled_start))
            scaled_dur = max(200, min(total_ms - scaled_start, scaled_dur))
            op.start_offset_ms = scaled_start
            op.duration_ms = scaled_dur
            op_anchor_map[op.semantic_id] = scaled_start

    # Align attention cues to stay inside the segment and track their target op if bunched
    ratio = total_ms / old_ms
    for cue in seg.attention_cues:
        scaled_start = int(round(cue.start_offset_ms * ratio))
        if cue.target_id in op_anchor_map and scaled_start < op_anchor_map[cue.target_id]:
            scaled_start = min(total_ms - 250, op_anchor_map[cue.target_id] + 150)
        cue.start_offset_ms = max(0, min(total_ms - 250, scaled_start))
        cue.duration_ms = max(250, min(total_ms - cue.start_offset_ms, int(round(cue.duration_ms * ratio))))


def _normalize_diagram_payload(op) -> None:
    """Normalizes shorthand or non-standard diagram payloads (bounds, type->kind, flat params) into DiagramEngine format."""
    payload = op.payload or {}
    if payload.get("svg"):
        return

    # 1. Normalize bounds snake_case -> camelCase
    raw_bounds = payload.get("bounds")
    if isinstance(raw_bounds, dict):
        payload["bounds"] = {
            "xMin": raw_bounds.get("xMin", raw_bounds.get("x_min", -4)),
            "xMax": raw_bounds.get("xMax", raw_bounds.get("x_max", 4)),
            "yMin": raw_bounds.get("yMin", raw_bounds.get("y_min", -4)),
            "yMax": raw_bounds.get("yMax", raw_bounds.get("y_max", 4)),
        }

    # 2. If primitives already exist, normalize type->kind, id->semantic_id, and flat coords->params
    raw_prims = payload.get("primitives")
    if isinstance(raw_prims, list) and len(raw_prims) > 0:
        normalized_prims = []
        for idx, prim in enumerate(raw_prims):
            if not isinstance(prim, dict):
                continue
            kind = str(prim.get("kind") or prim.get("type") or "segment").strip().lower()
            sem_id = str(prim.get("semantic_id") or prim.get("id") or f"prim_{op.op_id}_{idx}")
            params = dict(prim.get("params") or {})

            p_from = prim.get("from") or prim.get("point1")
            p_to = prim.get("to") or prim.get("point2")
            if isinstance(p_from, (list, tuple)) and len(p_from) >= 2 and isinstance(p_to, (list, tuple)) and len(p_to) >= 2:
                params.setdefault("x1", float(p_from[0]))
                params.setdefault("y1", float(p_from[1]))
                params.setdefault("x2", float(p_to[0]))
                params.setdefault("y2", float(p_to[1]))

            coords = prim.get("coords") or prim.get("point")
            if isinstance(coords, (list, tuple)) and len(coords) >= 2:
                params.setdefault("x", float(coords[0]))
                params.setdefault("y", float(coords[1]))

            if "points" in prim and "points" not in params:
                params["points"] = prim["points"]
            if "label" in prim and "label" not in params:
                params["label"] = prim["label"]

            # Skip unrenderable primitives with missing coordinates so they don't break SVG rendering
            if kind in ("line", "segment", "chord", "tangent", "perpendicular") and not all(
                k in params for k in ("x1", "y1", "x2", "y2")
            ):
                continue
            if kind == "point" and not ("x" in params and "y" in params):
                continue
            if kind == "circle" and "r" not in params:
                continue
            if kind in ("polygon", "triangle") and not isinstance(params.get("points"), list):
                continue

            normalized_prims.append(
                {
                    "semantic_id": sem_id,
                    "kind": kind,
                    "color": prim.get("color") or "primary",
                    "fill": prim.get("fill"),
                    "params": params,
                }
            )
        payload["primitives"] = normalized_prims
        payload["primitive_ids"] = [p["semantic_id"] for p in normalized_prims]
        op.payload = payload
        return

    # 3. Shorthand vertices -> axes + polygon/segment + labeled points
    vertices = payload.get("vertices")
    if not isinstance(vertices, list) or len(vertices) < 2:
        return

    pts = []
    for v in vertices:
        if isinstance(v, (list, tuple)) and len(v) >= 2:
            try:
                pts.append([float(v[0]), float(v[1])])
            except (TypeError, ValueError):
                continue
    if len(pts) < 2:
        return

    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    span = max(max(xs) - min(xs), max(ys) - min(ys), 2.0)
    pad = max(1.0, span * 0.3)

    d_id = payload.get("diagram_id") or op.semantic_id or f"diag_{op.op_id}"
    prims = [
        {"semantic_id": f"{d_id}_axes", "kind": "axes", "params": {"step": 1}},
        {
            "semantic_id": f"{d_id}_shape",
            "kind": "polygon" if len(pts) >= 3 else "segment",
            "color": "blue",
            "fill": "rgba(124, 74, 33, 0.10)" if len(pts) >= 3 else None,
            "params": {"points": pts} if len(pts) >= 3 else {"x1": pts[0][0], "y1": pts[0][1], "x2": pts[1][0], "y2": pts[1][1]},
        },
    ]
    labels = payload.get("labels") if isinstance(payload.get("labels"), list) else []
    for idx, (x, y) in enumerate(pts):
        lbl = str(labels[idx]) if idx < len(labels) else f"P{idx + 1}"
        prims.append(
            {
                "semantic_id": f"{d_id}_pt_{idx}",
                "kind": "point",
                "color": "red" if idx == 0 else "green",
                "params": {"x": x, "y": y, "label": lbl, "labelOffset": [8, -8]},
            }
        )

    payload["diagram_id"] = d_id
    payload["bounds"] = {
        "xMin": min(0.0, min(xs)) - pad,
        "xMax": max(0.0, max(xs)) + pad,
        "yMin": min(0.0, min(ys)) - pad,
        "yMax": max(0.0, max(ys)) + pad,
    }
    payload["primitives"] = prims
    payload["primitive_ids"] = [p["semantic_id"] for p in prims]
    op.payload = payload


def _enforce_single_final_box_result(notebook: StructuredNotebook) -> None:
    """Ensures only the final result uses `box_result`; earlier ones become `render_equation`."""
    box_ops = [
        op
        for page in notebook.pages
        for seg in page.segments
        for op in seg.operations
        if op.op_type == "box_result"
    ]
    if len(box_ops) <= 1:
        return
    for op in box_ops[:-1]:
        op.op_type = "render_equation"
        payload = op.payload or {}
        payload.setdefault("tone", "green")
        op.payload = payload


def normalize_notebook_timing(notebook: StructuredNotebook) -> StructuredNotebook:
    """Normalizes every segment's operation & attention-cue timeline across all pages."""
    _enforce_single_final_box_result(notebook)
    for page in notebook.pages:
        for seg in page.segments:
            for op in seg.operations:
                if op.op_type == "draw_diagram":
                    _normalize_diagram_payload(op)
            normalize_segment_timing(seg, target_duration_ms=seg.audio_duration_ms)
    return notebook
