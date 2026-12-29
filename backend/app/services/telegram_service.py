from __future__ import annotations

import html
import logging
from typing import Optional

import httpx

logger = logging.getLogger(__name__)


class TelegramFeedbackService:
    """Delivers student feedback messages directly to a configured Telegram bot chat."""

    API_BASE = "https://api.telegram.org"

    def __init__(
        self,
        bot_token: str = "",
        chat_id: str = "",
        *,
        timeout_seconds: float = 10.0,
    ):
        self.bot_token = (bot_token or "").strip()
        self.chat_id = (chat_id or "").strip()
        self.timeout_seconds = timeout_seconds

    @property
    def is_configured(self) -> bool:
        return bool(self.bot_token and self.chat_id)

    def format_message(
        self,
        *,
        feedback_id: str,
        category: str,
        rating: int,
        message: str,
        page_context: str = "app",
        notebook_id: Optional[str] = None,
        question_preview: Optional[str] = None,
        user_label: Optional[str] = None,
        contact_email: Optional[str] = None,
    ) -> str:
        stars = "★" * rating + "☆" * max(0, 5 - rating)
        lines = [
            "<b>📝 New EduNotes Feedback</b>",
            f"<b>Category:</b> {html.escape(category)}",
            f"<b>Rating:</b> {stars} ({rating}/5)",
            f"<b>Screen:</b> {html.escape(page_context)}",
        ]
        if user_label:
            lines.append(f"<b>Learner:</b> {html.escape(user_label)}")
        if contact_email:
            lines.append(f"<b>Contact:</b> {html.escape(contact_email)}")
        if notebook_id:
            lines.append(f"<b>Notebook ID:</b> <code>{html.escape(notebook_id)}</code>")
        if question_preview:
            preview = question_preview[:220] + ("..." if len(question_preview) > 220 else "")
            lines.append(f"<b>Question:</b> <i>{html.escape(preview)}</i>")
        lines.append("")
        lines.append(f"<b>Message:</b>\n{html.escape(message)}")
        lines.append(f"\n<i>Ref: {html.escape(feedback_id)}</i>")
        return "\n".join(lines)

    async def send_feedback(
        self,
        *,
        feedback_id: str,
        category: str,
        rating: int,
        message: str,
        page_context: str = "app",
        notebook_id: Optional[str] = None,
        question_preview: Optional[str] = None,
        user_label: Optional[str] = None,
        contact_email: Optional[str] = None,
    ) -> bool:
        if not self.is_configured:
            logger.info("Telegram bot not configured; feedback %s persisted in database only", feedback_id)
            return False

        text = self.format_message(
            feedback_id=feedback_id,
            category=category,
            rating=rating,
            message=message,
            page_context=page_context,
            notebook_id=notebook_id,
            question_preview=question_preview,
            user_label=user_label,
            contact_email=contact_email,
        )
        url = f"{self.API_BASE}/bot{self.bot_token}/sendMessage"
        payload = {
            "chat_id": self.chat_id,
            "text": text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                res = await client.post(url, json=payload)
                res.raise_for_status()
                body = res.json()
                return bool(body.get("ok", True))
        except Exception as exc:
            logger.warning("Failed to deliver feedback %s to Telegram: %s", feedback_id, exc)
            return False
