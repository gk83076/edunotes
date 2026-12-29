from pathlib import Path
from typing import Any, Dict, List, Optional, Type, TypeVar

import pytest
from pydantic import BaseModel

from app.audio.audio_service import AudioService
from app.audio.tts_base import MockToneTTSProvider
from app.core.config import Settings
from app.core.file_extractor import ExtractedAttachment
from app.generation.llm_provider import LLMProvider
from app.generation.pipeline import (
    CombinedPlan,
    QuestionUnderstanding,
    SolutionGenerationPipeline,
    SolutionPlan,
)
from app.generation.sync_normalizer import (
    find_written_hinglish_violations,
    normalize_notebook_timing,
)
from app.generation.test_problem_generator import build_test_problem_notebook
from app.schemas.notebook import NotebookPage, StructuredNotebook
from app.storage.object_storage import LocalObjectStorage

T = TypeVar("T", bound=BaseModel)


class FakeTeacherLLMProvider(LLMProvider):
    """Mocked 3-stage LLM provider verifying thought-process prompts and Hinglish rules."""

    def __init__(self, *, language: str = "en"):
        self.language = language
        self.calls: List[Dict[str, Any]] = []

    @property
    def provider_name(self) -> str:
        return "fake_teacher_llm"

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[T],
        attachments: Optional[List[ExtractedAttachment]] = None,
    ) -> T:
        self.calls.append(
            {
                "system_prompt": system_prompt,
                "user_prompt": user_prompt,
                "model": response_model.__name__,
                "attachment_count": len(attachments or []),
            }
        )
        if response_model is CombinedPlan:
            return CombinedPlan(
                problem_statement="Find the derivative of x^2 + 3x from first principles.",
                domain="Calculus",
                givens=["f(x) = x^2 + 3x"],
                unknowns=["f'(x)"],
                hidden_clues=["Binomial expansion of (x + h)^2 cancels x^2 cleanly"],
                common_pitfalls=["Forgetting to divide every term by h before setting h -> 0"],
                needs_coordinate_diagram=False,
                question_breakdown="We want the instantaneous slope of x^2 + 3x at any x.",
                first_thoughts="Direct limit definition works cleanly once (x+h)^2 expands.",
                intuition_hook="Secant slope approaches tangent slope as h shrinks to zero.",
                key_insights=["Compute f(x+h) - f(x)", "Factor out h before letting h -> 0"],
                logical_stages=["Understanding the Question & Thought Process"],
                final_answer="2x + 3",
                verification_steps=["Power rule check: d/dx(x^2 + 3x) = 2x + 3."],
            )
        if response_model is NotebookPage:
            narr_text_1 = (
                "Chaliye pehle question aur thought process ko samajhte hain."
                if self.language == "hinglish"
                else "Let us first understand what the derivative question asks and what thought comes to mind."
            )
            return NotebookPage.model_validate(
                {
                    "page_id": "page_1",
                    "page_number": 1,
                    "title": "Understanding the Question & Thought Process",
                    "stage_goal": "Restate the limit definition and why canceling h matters.",
                    "segments": [
                        {
                            "segment_id": "p1_s1",
                            "narration_text": narr_text_1,
                            "audio_duration_ms": 6000,
                            "operations": [
                                {
                                    "op_id": "op_1",
                                    "semantic_id": "h1",
                                    "op_type": "write_heading",
                                    "start_offset_ms": 0,
                                    "duration_ms": 600,
                                    "payload": {"text": "1. Understanding the Question"},
                                },
                                {
                                    "op_id": "op_2",
                                    "semantic_id": "t1",
                                    "op_type": "reveal_text",
                                    "start_offset_ms": 100,
                                    "duration_ms": 700,
                                    "payload": {"text": "First thought: use the limit definition of derivative and cancel h cleanly."},
                                },
                                {
                                    "op_id": "op_3",
                                    "semantic_id": "eq_1",
                                    "op_type": "render_equation",
                                    "start_offset_ms": 200,
                                    "duration_ms": 700,
                                    "payload": {"latex": "f'(x) = 2x + 3", "label": "Final Result"},
                                },
                            ],
                            "attention_cues": [
                                {
                                    "cue_id": "c_1",
                                    "gesture": "point_at",
                                    "target_id": "eq_1",
                                    "start_offset_ms": 100,
                                    "duration_ms": 800,
                                }
                            ],
                        }
                    ],
                }
            )

        narr_text_1 = (
            "Chaliye pehle question aur thought process ko samajhte hain."
            if self.language == "hinglish"
            else "Let us first understand what the derivative question asks and what thought comes to mind."
        )
        raw = {
            "notebook_id": "nb_temp",
            "language": self.language,
            "question": "Find derivative of x^2 + 3x",
            "givens": ["f(x) = x^2 + 3x"],
            "unknowns": ["f'(x)"],
            "final_answer": "2x + 3",
            "verification_steps": ["Power rule check gives 2x + 3"],
            "pages": [
                {
                    "page_id": "page_1",
                    "page_number": 1,
                    "title": "Understanding the Question & Thought Process",
                    "stage_goal": "Restate the limit definition and why canceling h matters.",
                    "segments": [
                        {
                            "segment_id": "p1_s1",
                            "narration_text": narr_text_1,
                            "audio_duration_ms": 6000,
                            # Deliberately bunched together at 0ms so sync normalizer spreads them out
                            "operations": [
                                {
                                    "op_id": "op_1",
                                    "semantic_id": "h1",
                                    "op_type": "write_heading",
                                    "start_offset_ms": 0,
                                    "duration_ms": 600,
                                    "payload": {"text": "1. Understanding the Question"},
                                },
                                {
                                    "op_id": "op_2",
                                    "semantic_id": "t1",
                                    "op_type": "reveal_text",
                                    "start_offset_ms": 100,
                                    "duration_ms": 700,
                                    "payload": {"text": "First thought: use the limit definition of derivative and cancel h cleanly."},
                                },
                                {
                                    "op_id": "op_3",
                                    "semantic_id": "eq_1",
                                    "op_type": "render_equation",
                                    "start_offset_ms": 200,
                                    "duration_ms": 700,
                                    "payload": {"latex": "f'(x) = 2x + 3", "label": "Final Result"},
                                },
                            ],
                            "attention_cues": [
                                {
                                    "cue_id": "c_1",
                                    "gesture": "point_at",
                                    "target_id": "eq_1",
                                    "start_offset_ms": 100,
                                    "duration_ms": 800,
                                }
                            ],
                        }
                    ],
                }
            ],
        }
        return StructuredNotebook.model_validate(raw)

    async def generate_json(self, **kwargs) -> Dict[str, Any]:
        return {}


def test_deterministic_hinglish_keeps_all_written_content_in_english():
    nb_hi = build_test_problem_notebook(
        "Let the line x + y = 1 meet x^2 + y^2 = 4 at A and B and perpendicular through M meets C and D. Find area ADBC.",
        language="hinglish",
    )
    assert find_written_hinglish_violations(nb_hi) == []

    # Check Stage 1 includes thought process segment
    seg_ids = [s.segment_id for s in nb_hi.pages[0].segments]
    assert "p1_seg5" in seg_ids
    # Spoken Hinglish should include Hindi conversational connectors while math terms stay English
    spoken = " ".join(s.narration_text for s in nb_hi.pages[0].segments).lower()
    assert "circle" in spoken and "chord" in spoken and "midpoint" in spoken
    assert "samajhna" in spoken


def test_hinglish_violation_detector_flags_non_english_written_text():
    nb = build_test_problem_notebook("Solve x+y=1 for ADBC", language="hinglish")
    nb.pages[0].segments[0].operations[1].payload["text"] = "Chaliye pehle dekho diagram"
    violations = find_written_hinglish_violations(nb)
    assert len(violations) >= 1
    assert "non-English" in violations[0]


def test_sync_normalizer_distributes_bunched_operations_across_narration():
    nb = StructuredNotebook.model_validate(
        {
            "notebook_id": "nb_sync",
            "language": "en",
            "question": "Explain quadratic vertex",
            "pages": [
                {
                    "page_id": "p1",
                    "page_number": 1,
                    "title": "Vertex Form",
                    "segments": [
                        {
                            "segment_id": "s1",
                            "narration_text": "First write the heading then examine the quadratic vertex equation.",
                            "audio_duration_ms": 6000,
                            "operations": [
                                {
                                    "op_id": "op1",
                                    "semantic_id": "sem1",
                                    "op_type": "write_heading",
                                    "start_offset_ms": 0,
                                    "duration_ms": 500,
                                    "payload": {"text": "First Heading"},
                                },
                                {
                                    "op_id": "op2",
                                    "semantic_id": "sem2",
                                    "op_type": "render_equation",
                                    "start_offset_ms": 100,
                                    "duration_ms": 600,
                                    "payload": {"latex": "y = a(x-h)^2 + k", "label": "Quadratic Vertex"},
                                },
                            ],
                            "attention_cues": [
                                {
                                    "cue_id": "cue1",
                                    "gesture": "point_at",
                                    "target_id": "sem2",
                                    "start_offset_ms": 50,
                                    "duration_ms": 800,
                                }
                            ],
                        }
                    ],
                }
            ],
        }
    )

    normalized = normalize_notebook_timing(nb)
    seg = normalized.pages[0].segments[0]
    op1, op2 = seg.operations
    cue = seg.attention_cues[0]

    assert op2.start_offset_ms > op1.start_offset_ms
    assert op2.start_offset_ms + op2.duration_ms <= seg.audio_duration_ms
    assert cue.start_offset_ms >= op2.start_offset_ms
    assert cue.start_offset_ms + cue.duration_ms <= seg.audio_duration_ms


@pytest.mark.asyncio
async def test_pipeline_3_stage_flow_with_attachments_and_audio_alignment(tmp_path: Path):
    storage = LocalObjectStorage(tmp_path / "storage", "/storage")
    settings = Settings(tts_provider="mock_tone", object_storage_dir=tmp_path / "storage")
    audio_svc = AudioService(MockToneTTSProvider(sample_rate=24000), storage, settings)
    fake_llm = FakeTeacherLLMProvider(language="hinglish")
    pipeline = SolutionGenerationPipeline(llm_provider=fake_llm, audio_service=audio_svc)

    attachments = [
        ExtractedAttachment(filename="board.png", mime_type="image/png", binary_data=b"\x89PNG\r\n")
    ]
    notebook = await pipeline.generate(
        question="Find derivative of x^2 + 3x",
        language="hinglish",
        generate_audio=True,
        attachments=attachments,
    )

    assert len(fake_llm.calls) == 2
    assert fake_llm.calls[0]["model"] == "CombinedPlan"
    assert fake_llm.calls[0]["attachment_count"] == 1
    assert fake_llm.calls[1]["model"] == "NotebookPage"
    assert "SAFETY & LEGAL COMPLIANCE DIRECTIVES" in fake_llm.calls[0]["system_prompt"]
    assert "100% PURE ENGLISH" in fake_llm.calls[1]["system_prompt"]

    seg = notebook.pages[0].segments[0]
    assert seg.audio_url is not None and seg.audio_url.startswith("/storage/audio/")
    for op in seg.operations:
        assert op.start_offset_ms + op.duration_ms <= seg.audio_duration_ms
    assert find_written_hinglish_violations(notebook) == []
