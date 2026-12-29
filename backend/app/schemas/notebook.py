from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, model_validator


LanguageMode = Literal["en", "hinglish"]
SolutionMode = Literal["quick", "detailed"]
ModelChoice = Literal["default", "glm5.3-flash", "deepseekv4.1-flash-1017"]

VisualOpType = Literal[
    "write_heading",
    "reveal_text",
    "render_equation",
    "draw_diagram",
    "highlight_equation",
    "underline_expression",
    "circle_value",
    "connect_arrow",
    "callout_note",
    "box_result",
]

AttentionGesture = Literal[
    "point_at",
    "trace_path",
    "spotlight",
    "connect_arrow",
    "trace_highlight",
]

DiagramPrimitiveKind = Literal[
    "axes",
    "circle",
    "arc",
    "curve",
    "line",
    "segment",
    "chord",
    "tangent",
    "perpendicular",
    "polygon",
    "triangle",
    "point",
    "angle_marker",
    "distance_marker",
]


class DiagramBounds(BaseModel):
    xMin: float = -4.0
    xMax: float = 4.0
    yMin: float = -4.0
    yMax: float = 4.0


_OP_TYPE_ALIASES: Dict[str, str] = {
    "heading": "write_heading",
    "title": "write_heading",
    "text": "reveal_text",
    "paragraph": "reveal_text",
    "equation": "render_equation",
    "math": "render_equation",
    "diagram": "draw_diagram",
    "svg": "draw_diagram",
    "highlight": "highlight_equation",
    "underline": "underline_expression",
    "circle": "circle_value",
    "arrow": "connect_arrow",
    "callout": "callout_note",
    "note": "callout_note",
    "warning": "callout_note",
    "result": "box_result",
    "final_answer": "box_result",
}
_VALID_OP_TYPES = {
    "write_heading", "reveal_text", "render_equation", "draw_diagram",
    "highlight_equation", "underline_expression", "circle_value",
    "connect_arrow", "callout_note", "box_result",
}

_GESTURE_ALIASES: Dict[str, str] = {
    "point": "point_at",
    "pointer": "point_at",
    "hand": "point_at",
    "trace": "trace_path",
    "draw": "trace_path",
    "focus": "spotlight",
    "arrow": "connect_arrow",
    "highlight": "trace_highlight",
    "circle_value": "trace_highlight",
    "highlight_equation": "trace_highlight",
    "underline_expression": "trace_highlight",
}
_VALID_GESTURES = {"point_at", "trace_path", "spotlight", "connect_arrow", "trace_highlight"}

_DIAGRAM_KIND_ALIASES: Dict[str, str] = {
    "rect": "polygon",
    "rectangle": "polygon",
    "square": "polygon",
    "quadrilateral": "polygon",
    "ray": "line",
    "vector": "segment",
    "dot": "point",
    "angle": "angle_marker",
    "distance": "distance_marker",
}
_VALID_DIAGRAM_KINDS = {
    "axes", "circle", "arc", "curve", "line", "segment", "chord",
    "tangent", "perpendicular", "polygon", "triangle", "point",
    "angle_marker", "distance_marker",
}

_VALID_TONE_STYLES = {"warm_intro", "curious", "clear_step", "aha_moment", "takeaway"}


class DiagramPrimitive(BaseModel):
    semantic_id: str = Field(..., min_length=1)
    kind: DiagramPrimitiveKind
    color: str = "primary"
    fill: Optional[str] = None
    params: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="before")
    @classmethod
    def _normalize_primitive(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        if not data.get("semantic_id"):
            data["semantic_id"] = f"prim_{uuid.uuid4().hex[:8]}"
        raw_kind = str(data.get("kind") or "").strip().lower()
        if raw_kind not in _VALID_DIAGRAM_KINDS:
            data["kind"] = _DIAGRAM_KIND_ALIASES.get(raw_kind, "segment")
        return data


class VisualOperation(BaseModel):
    op_id: str = Field(..., min_length=1)
    semantic_id: str = Field(..., min_length=1)
    op_type: VisualOpType
    start_offset_ms: int = Field(ge=0)
    duration_ms: int = Field(ge=200)
    payload: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="before")
    @classmethod
    def _normalize_op(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        if not data.get("op_id"):
            data["op_id"] = f"op_{uuid.uuid4().hex[:8]}"
        if not data.get("semantic_id"):
            data["semantic_id"] = f"sem_{uuid.uuid4().hex[:8]}"
        raw_type = str(data.get("op_type") or "").strip().lower()
        if raw_type not in _VALID_OP_TYPES:
            data["op_type"] = _OP_TYPE_ALIASES.get(raw_type, "reveal_text")
        if int(data.get("start_offset_ms") or 0) < 0:
            data["start_offset_ms"] = 0
        if int(data.get("duration_ms") or 0) < 200:
            data["duration_ms"] = 1000
        return data


class AttentionCue(BaseModel):
    cue_id: str = Field(..., min_length=1)
    gesture: AttentionGesture
    target_id: str = Field(..., min_length=1)
    secondary_target_id: Optional[str] = None
    label: Optional[str] = None
    start_offset_ms: int = Field(ge=0)
    duration_ms: int = Field(ge=200)

    @model_validator(mode="before")
    @classmethod
    def _normalize_cue(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        if not data.get("cue_id"):
            data["cue_id"] = f"cue_{uuid.uuid4().hex[:8]}"
        if not data.get("target_id"):
            data["target_id"] = "page_1"
        raw_gesture = str(data.get("gesture") or "").strip().lower()
        if raw_gesture not in _VALID_GESTURES:
            data["gesture"] = _GESTURE_ALIASES.get(raw_gesture, "point_at")
        if int(data.get("start_offset_ms") or 0) < 0:
            data["start_offset_ms"] = 0
        if int(data.get("duration_ms") or 0) < 200:
            data["duration_ms"] = 1000
        return data


class NarrationExpression(BaseModel):
    """Expressive voice controls passed to Sarvam Bulbul v4 Flash per teaching segment."""

    tone_style: Literal["warm_intro", "curious", "clear_step", "aha_moment", "takeaway"] = "clear_step"
    pace: float = Field(default=1.0, ge=0.5, le=2.0)
    pitch: float = Field(default=0.0, ge=-0.5, le=0.5)
    loudness: float = Field(default=1.0, ge=0.1, le=2.5)
    temperature: float = Field(default=0.65, ge=0.01, le=1.0)

    @model_validator(mode="before")
    @classmethod
    def _normalize_expression(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        if data.get("tone_style") not in _VALID_TONE_STYLES:
            data["tone_style"] = "clear_step"
        if "pace" in data:
            data["pace"] = max(0.5, min(2.0, float(data["pace"])))
        if "pitch" in data:
            data["pitch"] = max(-0.5, min(0.5, float(data["pitch"])))
        if "loudness" in data:
            data["loudness"] = max(0.1, min(2.5, float(data["loudness"])))
        if "temperature" in data:
            data["temperature"] = max(0.01, min(1.0, float(data["temperature"])))
        return data


class NarrationSegment(BaseModel):
    segment_id: str = Field(..., min_length=1)
    narration_text: str = Field(..., min_length=1)
    audio_url: Optional[str] = None
    audio_duration_ms: int = Field(default=3000, ge=250)
    expression: NarrationExpression = Field(default_factory=NarrationExpression)
    operations: List[VisualOperation] = Field(default_factory=list)
    attention_cues: List[AttentionCue] = Field(default_factory=list)


class NotebookPage(BaseModel):
    page_id: str = Field(..., min_length=1)
    page_number: int = Field(ge=1)
    title: str = Field(..., min_length=1)
    stage_goal: str = ""
    segments: List[NarrationSegment] = Field(default_factory=list)


class StructuredNotebook(BaseModel):
    notebook_id: str = Field(..., min_length=1)
    schema_version: str = "1.0"
    language: LanguageMode = "en"
    question: str = Field(..., min_length=3)
    attachment_names: List[str] = Field(default_factory=list)
    givens: List[str] = Field(default_factory=list)
    unknowns: List[str] = Field(default_factory=list)
    final_answer: str = ""
    verification_steps: List[str] = Field(default_factory=list)
    pages: List[NotebookPage] = Field(min_length=1)
    total_duration_ms: Optional[int] = None


class QuestionSubmitRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=6000)
    language: LanguageMode = "en"
    solution_mode: SolutionMode = "detailed"
    model_choice: ModelChoice = "default"
    generate_audio: bool = True


class QuestionJobResponse(BaseModel):
    job_id: str
    question_id: str
    notebook_id: Optional[str] = None
    status: Literal["queued", "understanding", "planning", "partial_ready", "synthesizing_audio", "completed", "failed"]
    progress_pct: int = 0
    pages_ready: int = 0
    error: Optional[str] = None
    notebook: Optional[StructuredNotebook] = None


class SessionUpdateRequest(BaseModel):
    current_page_index: Optional[int] = Field(default=None, ge=0)
    last_position_ms: Optional[int] = Field(default=None, ge=0)
    bookmarked_step_ids: Optional[List[str]] = None
    view_mode: Optional[Literal["animated", "completed_notes"]] = None


class SessionResponse(BaseModel):
    session_id: str
    notebook_id: str
    current_page_index: int = 0
    last_position_ms: int = 0
    bookmarked_step_ids: List[str] = Field(default_factory=list)
    view_mode: Literal["animated", "completed_notes"] = "animated"


class UserProfile(BaseModel):
    user_id: str
    email: str
    name: str
    picture_url: Optional[str] = None


class GoogleAuthRequest(BaseModel):
    credential: str = Field(..., min_length=10)


class AuthResponse(BaseModel):
    access_token: str
    user: UserProfile


class HistoryItem(BaseModel):
    question_id: str
    notebook_id: str
    question_text: str
    language: LanguageMode = "en"
    final_answer: str = ""
    pages_count: int = 0
    total_duration_ms: int = 0
    attachment_names: List[str] = Field(default_factory=list)
    created_at: datetime


FeedbackCategory = Literal[
    "explanation_quality",
    "bug",
    "feature_request",
    "ui_design",
    "other",
]


class FeedbackCreateRequest(BaseModel):
    category: FeedbackCategory = "other"
    rating: int = Field(ge=1, le=5)
    message: str = Field(..., min_length=3, max_length=2000)
    page_context: str = Field(default="app", max_length=64)
    notebook_id: Optional[str] = Field(default=None, max_length=64)
    question_preview: Optional[str] = Field(default=None, max_length=300)
    contact_email: Optional[str] = Field(default=None, max_length=256)


class FeedbackResponse(BaseModel):
    feedback_id: str
    saved: bool = True
    telegram_delivered: bool = False
    status_message: str
