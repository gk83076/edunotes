from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.auth import create_access_token
from app.core.config import Settings
from app.db.models import FeedbackRecord
from app.main import create_app
from app.services.telegram_service import TelegramFeedbackService


@pytest.mark.asyncio
async def test_telegram_service_formatting_and_delivery():
    svc = TelegramFeedbackService(bot_token="bot123:ABC", chat_id="-100999")
    assert svc.is_configured is True

    formatted = svc.format_message(
        feedback_id="fb_01",
        category="explanation_quality",
        rating=4,
        message="Loved the diagram <script> & midpoint proof!",
        page_context="session",
        notebook_id="nb_abc",
        question_preview="Let x+y=1 meet circle...",
        user_label="Student (s@example.com)",
    )
    assert "&lt;script&gt; &amp;" in formatted
    assert "★★★★☆ (4/5)" in formatted
    assert "nb_abc" in formatted

    mock_response = MagicMock()
    mock_response.json.return_value = {"ok": True}
    mock_response.raise_for_status.return_value = None

    with patch("app.services.telegram_service.httpx.AsyncClient") as client_cls:
        client_inst = client_cls.return_value.__aenter__.return_value
        client_inst.post = AsyncMock(return_value=mock_response)
        ok = await svc.send_feedback(
            feedback_id="fb_01",
            category="bug",
            rating=5,
            message="Fast and crisp!",
        )
        assert ok is True
        args, kwargs = client_inst.post.call_args
        assert "api.telegram.org/botbot123:ABC/sendMessage" in args[0]
        assert kwargs["json"]["chat_id"] == "-100999"

    # Unconfigured returns False without raising
    unconfigured = TelegramFeedbackService(bot_token="", chat_id="")
    assert unconfigured.is_configured is False
    assert await unconfigured.send_feedback(feedback_id="fb_02", category="other", rating=3, message="Nice") is False


def test_feedback_endpoint_persists_to_db_delivers_to_telegram_and_rate_limits(tmp_path: Path):
    settings = Settings(
        llm_provider="deterministic",
        tts_provider="mock_tone",
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'fb.db'}",
        redis_url="redis://127.0.0.1:6399/0",
        object_storage_dir=tmp_path / "storage",
        telegram_bot_token="bot123:TOKEN",
        telegram_chat_id="998877",
        auth_secret="test-secret",
        rate_limit_feedback_per_min=2,
    )
    app = create_app(settings)
    mock_response = MagicMock()
    mock_response.json.return_value = {"ok": True}
    mock_response.raise_for_status.return_value = None

    with patch("app.services.telegram_service.httpx.AsyncClient") as client_cls:
        client_inst = client_cls.return_value.__aenter__.return_value
        client_inst.post = AsyncMock(return_value=mock_response)

        with TestClient(app) as client:
            # Invalid rating
            bad_rating = client.post(
                "/api/feedback",
                json={"category": "bug", "rating": 7, "message": "Great"},
            )
            assert bad_rating.status_code == 422

            # XSS payload rejected
            xss = client.post(
                "/api/feedback",
                json={"category": "other", "rating": 5, "message": "<script>alert(1)</script> bad"},
            )
            assert xss.status_code == 400

            token = create_access_token(user_id="usr_42", email="a@example.com", secret="test-secret")
            ok_res = client.post(
                "/api/feedback",
                headers={"Authorization": f"Bearer {token}"},
                json={
                    "category": "feature_request",
                    "rating": 5,
                    "message": "The perpendicular bisector intuition helped a lot!",
                    "page_context": "session",
                    "notebook_id": "nb_demo",
                    "question_preview": "Circle chord problem",
                    "contact_email": "student@example.com",
                },
            )
            assert ok_res.status_code == 200
            body = ok_res.json()
            assert body["saved"] is True
            assert body["telegram_delivered"] is True

            # Verify DB saved row
            async def _fetch_row():
                async with app.state.db.session() as db_sess:
                    row = (await db_sess.execute(select(FeedbackRecord).where(FeedbackRecord.id == body["feedback_id"]))).scalar_one()
                    return row

            import asyncio
            saved_row = asyncio.run(_fetch_row())
            assert saved_row.user_id == "usr_42"
            assert saved_row.telegram_delivered is True
            assert saved_row.notebook_id == "nb_demo"

            # Second request works (limit=2), third hits 429
            second = client.post(
                "/api/feedback",
                headers={"Authorization": f"Bearer {token}"},
                json={"category": "ui_design", "rating": 4, "message": "Warm brown dark mode looks cozy."},
            )
            third = client.post(
                "/api/feedback",
                headers={"Authorization": f"Bearer {token}"},
                json={"category": "other", "rating": 5, "message": "One too many."},
            )
            assert second.status_code == 200
            assert third.status_code == 429
