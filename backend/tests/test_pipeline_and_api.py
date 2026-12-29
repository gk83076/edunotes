import math
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.generation.test_problem_generator import build_test_problem_notebook
from app.main import create_app


TEST_QUESTION = (
    "Let the line x + y = 1 meet the circle x² + y² = 4 at points A and B. "
    "If the line perpendicular to AB and passing through the midpoint of chord AB "
    "intersects the circle at C and D, then find the area of quadrilateral ADBC."
)


def test_deterministic_test_problem_math_and_schema():
    nb_en = build_test_problem_notebook(TEST_QUESTION, language="en")
    assert len(nb_en.pages) == 7
    assert "2√14" in nb_en.final_answer

    # Verify exact mathematical coordinates embedded in Page 3 diagram
    p3_ops = nb_en.pages[2].segments[0].operations
    diag_op = next(op for op in p3_ops if op.op_type == "draw_diagram")
    prims = {p["semantic_id"]: p for p in diag_op.payload["primitives"]}

    pt_a = prims["p3_point_A"]["params"]
    pt_b = prims["p3_point_B"]["params"]
    pt_c = prims["p3_point_C"]["params"]
    pt_d = prims["p3_point_D"]["params"]

    ab_len = math.hypot(pt_b["x"] - pt_a["x"], pt_b["y"] - pt_a["y"])
    cd_len = math.hypot(pt_d["x"] - pt_c["x"], pt_d["y"] - pt_c["y"])
    area = 0.5 * ab_len * cd_len

    assert ab_len == pytest.approx(math.sqrt(14), rel=1e-5)
    assert cd_len == pytest.approx(4.0, rel=1e-5)
    assert area == pytest.approx(2 * math.sqrt(14), rel=1e-5)

    # Verify Hinglish mode generates valid schema with Hinglish narration
    nb_hi = build_test_problem_notebook(TEST_QUESTION, language="hinglish")
    assert nb_hi.language == "hinglish"
    assert "samajhna" in nb_hi.pages[0].segments[0].narration_text.lower()


def test_fastapi_end_to_end_question_and_session_flow(tmp_path: Path):
    settings = Settings(
        llm_provider="deterministic",
        tts_provider="mock_tone",
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'test.db'}",
        redis_url="redis://127.0.0.1:6399/0",
        object_storage_dir=tmp_path / "storage",
    )
    app = create_app(settings)

    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        submit = client.post(
            "/api/questions",
            json={"question": TEST_QUESTION, "language": "en", "generate_audio": True},
        )
        assert submit.status_code == 200
        job_id = submit.json()["job_id"]

        # Poll background job until completed
        job_data = submit.json()
        for _ in range(40):
            if job_data["status"] == "completed":
                break
            time.sleep(0.05)
            job_data = client.get(f"/api/jobs/{job_id}").json()

        assert job_data["status"] == "completed"
        notebook = job_data["notebook"]
        assert len(notebook["pages"]) == 7
        assert notebook["total_duration_ms"] > 10000

        # Check generated audio URL is downloadable from /storage
        first_audio_url = notebook["pages"][0]["segments"][0]["audio_url"]
        assert first_audio_url.startswith("/storage/audio/")
        audio_res = client.get(first_audio_url)
        assert audio_res.status_code == 200
        assert audio_res.content[:4] == b"RIFF"

        # Session persistence + bookmarking
        nb_id = notebook["notebook_id"]
        sess = client.get(f"/api/notebooks/{nb_id}/session").json()
        assert sess["notebook_id"] == nb_id

        updated = client.patch(
            f"/api/sessions/{sess['session_id']}",
            json={
                "current_page_index": 3,
                "last_position_ms": 14500,
                "bookmarked_step_ids": ["p4_op5"],
                "view_mode": "completed_notes",
            },
        ).json()
        assert updated["current_page_index"] == 3
        assert updated["last_position_ms"] == 14500
        assert updated["bookmarked_step_ids"] == ["p4_op5"]
        assert updated["view_mode"] == "completed_notes"
