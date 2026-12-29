from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class UserRecord(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    google_sub: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(256), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    picture_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class QuestionRecord(Base):
    __tablename__ = "questions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    guest_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    question_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    attachment_names: Mapped[List[str]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class NotebookRecord(Base):
    __tablename__ = "notebooks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    question_id: Mapped[str] = mapped_column(ForeignKey("questions.id"), index=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    guest_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    schema_version: Mapped[str] = mapped_column(String(16), default="1.0")
    language: Mapped[str] = mapped_column(String(16), default="en")
    final_answer: Mapped[str] = mapped_column(String(256), default="")
    notebook_json: Mapped[Dict[str, Any]] = mapped_column(JSON, nullable=False)
    total_duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class LearningSessionRecord(Base):
    __tablename__ = "learning_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    notebook_id: Mapped[str] = mapped_column(ForeignKey("notebooks.id"), index=True)
    current_page_index: Mapped[int] = mapped_column(Integer, default=0)
    last_position_ms: Mapped[int] = mapped_column(Integer, default=0)
    bookmarked_step_ids: Mapped[List[str]] = mapped_column(JSON, default=list)
    view_mode: Mapped[str] = mapped_column(String(32), default="animated")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )


class AudioAssetRecord(Base):
    __tablename__ = "audio_assets"

    storage_key: Mapped[str] = mapped_column(String(160), primary_key=True)
    voice: Mapped[str] = mapped_column(String(64), nullable=False)
    language: Mapped[str] = mapped_column(String(16), nullable=False)
    duration_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    sample_rate: Mapped[int] = mapped_column(Integer, nullable=False, default=24000)
    audio_url: Mapped[str] = mapped_column(String(256), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class FeedbackRecord(Base):
    __tablename__ = "feedbacks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    guest_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="other")
    rating: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    page_context: Mapped[str] = mapped_column(String(64), nullable=False, default="app")
    notebook_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    question_preview: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    contact_email: Mapped[Optional[str]] = mapped_column(String(256), nullable=True)
    telegram_delivered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
