import hashlib
import uuid
from typing import List, Optional

from sqlalchemy import delete, or_, select

from app.db.models import (
    FeedbackRecord,
    LearningSessionRecord,
    NotebookRecord,
    QuestionRecord,
    UserRecord,
)
from app.db.session import DatabaseManager
from app.schemas.notebook import (
    HistoryItem,
    LanguageMode,
    SessionResponse,
    SessionUpdateRequest,
    StructuredNotebook,
    UserProfile,
)


class NotebookService:
    """Handles persistence for Google users, question history, notebooks, and learning sessions."""

    def __init__(self, db: DatabaseManager):
        self.db = db

    @staticmethod
    def hash_question(
        question: str,
        language: LanguageMode,
        attachment_names: Optional[List[str]] = None,
        solution_mode: str = "detailed",
    ) -> str:
        normalized = " ".join(question.strip().lower().split())
        att_sig = ",".join(sorted(attachment_names or []))
        return hashlib.sha256(f"{language}|{solution_mode}|{att_sig}|{normalized}".encode("utf-8")).hexdigest()

    async def upsert_google_user(
        self,
        *,
        google_sub: str,
        email: str,
        name: str,
        picture_url: Optional[str],
    ) -> UserProfile:
        async with self.db.session() as session:
            stmt = select(UserRecord).where(UserRecord.google_sub == google_sub)
            rec = (await session.execute(stmt)).scalar_one_or_none()
            if rec is None:
                rec = UserRecord(
                    id=f"usr_{uuid.uuid4().hex[:12]}",
                    google_sub=google_sub,
                    email=email,
                    name=name,
                    picture_url=picture_url,
                )
                session.add(rec)
            else:
                rec.email = email
                rec.name = name
                rec.picture_url = picture_url
            await session.commit()
            await session.refresh(rec)
            return UserProfile(
                user_id=rec.id,
                email=rec.email,
                name=rec.name,
                picture_url=rec.picture_url,
            )

    async def get_user_by_id(self, user_id: str) -> Optional[UserProfile]:
        async with self.db.session() as session:
            rec = await session.get(UserRecord, user_id)
            if rec is None:
                return None
            return UserProfile(
                user_id=rec.id,
                email=rec.email,
                name=rec.name,
                picture_url=rec.picture_url,
            )

    async def get_cached_notebook(
        self,
        question: str,
        language: LanguageMode,
        *,
        attachment_names: Optional[List[str]] = None,
        solution_mode: str = "detailed",
    ) -> Optional[StructuredNotebook]:
        if attachment_names:
            # Never return stale text-only cache when new images/PDFs/docs are uploaded
            return None
        q_hash = self.hash_question(question, language, solution_mode=solution_mode)
        async with self.db.session() as session:
            stmt = (
                select(NotebookRecord)
                .join(QuestionRecord, NotebookRecord.question_id == QuestionRecord.id)
                .where(
                    QuestionRecord.question_hash == q_hash,
                    NotebookRecord.language == language,
                )
                .order_by(NotebookRecord.created_at.desc())
                .limit(1)
            )
            res = await session.execute(stmt)
            record = res.scalar_one_or_none()
            if not record:
                return None
            return StructuredNotebook.model_validate(record.notebook_json)

    async def save_generated_notebook(
        self,
        *,
        question_id: str,
        question_text: str,
        notebook: StructuredNotebook,
        user_id: Optional[str] = None,
        guest_id: Optional[str] = None,
        attachment_names: Optional[List[str]] = None,
    ) -> None:
        q_hash = self.hash_question(question_text, notebook.language, attachment_names)
        async with self.db.session() as session:
            q_rec = await session.get(QuestionRecord, question_id)
            if q_rec is None:
                q_rec = QuestionRecord(
                    id=question_id,
                    user_id=user_id,
                    guest_id=guest_id,
                    question_text=notebook.question or question_text,
                    language=notebook.language,
                    question_hash=q_hash,
                    attachment_names=attachment_names or [],
                )
                session.add(q_rec)

            nb_rec = NotebookRecord(
                id=notebook.notebook_id,
                question_id=question_id,
                user_id=user_id,
                guest_id=guest_id,
                schema_version=notebook.schema_version,
                language=notebook.language,
                final_answer=notebook.final_answer or "",
                notebook_json=notebook.model_dump(mode="json"),
                total_duration_ms=notebook.total_duration_ms or 0,
            )
            session.add(nb_rec)
            await session.commit()

    async def record_cached_history_entry(
        self,
        *,
        question_id: str,
        question_text: str,
        cached_notebook: StructuredNotebook,
        user_id: Optional[str] = None,
        guest_id: Optional[str] = None,
    ) -> None:
        """Links an existing cached notebook to the current user/guest history if not already linked."""
        if not user_id and not guest_id:
            return
        async with self.db.session() as session:
            existing = await session.get(NotebookRecord, cached_notebook.notebook_id)
            if existing and ((user_id and existing.user_id == user_id) or (guest_id and existing.guest_id == guest_id)):
                return
            if existing and not existing.user_id and user_id:
                existing.user_id = user_id
                await session.commit()
                return
            # Create a lightweight clone entry pointing to the same notebook payload under a new ID
            cloned = cached_notebook.model_copy(update={"notebook_id": f"nb_{uuid.uuid4().hex[:12]}"})
            await self.save_generated_notebook(
                question_id=question_id,
                question_text=question_text,
                notebook=cloned,
                user_id=user_id,
                guest_id=guest_id,
                attachment_names=cached_notebook.attachment_names,
            )

    async def list_history(
        self,
        *,
        user_id: Optional[str] = None,
        guest_id: Optional[str] = None,
        limit: int = 40,
    ) -> List[HistoryItem]:
        async with self.db.session() as session:
            stmt = (
                select(NotebookRecord, QuestionRecord)
                .join(QuestionRecord, NotebookRecord.question_id == QuestionRecord.id)
            )
            if user_id:
                stmt = stmt.where(NotebookRecord.user_id == user_id)
            elif guest_id:
                stmt = stmt.where(
                    or_(NotebookRecord.guest_id == guest_id, NotebookRecord.user_id.is_(None))
                )
            else:
                stmt = stmt.where(NotebookRecord.user_id.is_(None))

            stmt = stmt.order_by(NotebookRecord.created_at.desc()).limit(limit)
            rows = (await session.execute(stmt)).all()

            items: List[HistoryItem] = []
            for nb_rec, q_rec in rows:
                pages = (nb_rec.notebook_json or {}).get("pages") or []
                items.append(
                    HistoryItem(
                        question_id=q_rec.id,
                        notebook_id=nb_rec.id,
                        question_text=q_rec.question_text,
                        language=nb_rec.language,  # type: ignore[arg-type]
                        final_answer=nb_rec.final_answer or (nb_rec.notebook_json or {}).get("final_answer", ""),
                        pages_count=len(pages),
                        total_duration_ms=nb_rec.total_duration_ms or 0,
                        attachment_names=q_rec.attachment_names or [],
                        created_at=nb_rec.created_at,
                    )
                )
            return items

    async def delete_history_item(
        self,
        notebook_id: str,
        *,
        user_id: Optional[str] = None,
        guest_id: Optional[str] = None,
    ) -> bool:
        async with self.db.session() as session:
            nb_rec = await session.get(NotebookRecord, notebook_id)
            if nb_rec is None:
                return False
            if user_id and nb_rec.user_id and nb_rec.user_id != user_id:
                return False
            if not user_id and nb_rec.user_id is not None:
                return False
            if not user_id and guest_id and nb_rec.guest_id and nb_rec.guest_id != guest_id:
                return False

            await session.execute(
                delete(LearningSessionRecord).where(
                    LearningSessionRecord.notebook_id == notebook_id
                )
            )
            await session.delete(nb_rec)
            await session.commit()
            return True

    async def get_notebook(self, notebook_id: str) -> Optional[StructuredNotebook]:
        async with self.db.session() as session:
            record = await session.get(NotebookRecord, notebook_id)
            if not record:
                return None
            return StructuredNotebook.model_validate(record.notebook_json)

    async def get_or_create_session(self, notebook_id: str) -> SessionResponse:
        async with self.db.session() as session:
            stmt = (
                select(LearningSessionRecord)
                .where(LearningSessionRecord.notebook_id == notebook_id)
                .order_by(LearningSessionRecord.updated_at.desc())
                .limit(1)
            )
            res = await session.execute(stmt)
            rec = res.scalar_one_or_none()
            if rec is None:
                rec = LearningSessionRecord(
                    id=f"sess_{uuid.uuid4().hex[:12]}",
                    notebook_id=notebook_id,
                    current_page_index=0,
                    last_position_ms=0,
                    bookmarked_step_ids=[],
                    view_mode="animated",
                )
                session.add(rec)
                await session.commit()
                await session.refresh(rec)

            return SessionResponse(
                session_id=rec.id,
                notebook_id=rec.notebook_id,
                current_page_index=rec.current_page_index,
                last_position_ms=rec.last_position_ms,
                bookmarked_step_ids=rec.bookmarked_step_ids or [],
                view_mode=rec.view_mode,  # type: ignore[arg-type]
            )

    async def update_session(
        self, session_id: str, patch: SessionUpdateRequest
    ) -> Optional[SessionResponse]:
        async with self.db.session() as session:
            rec = await session.get(LearningSessionRecord, session_id)
            if rec is None:
                return None
            if patch.current_page_index is not None:
                rec.current_page_index = patch.current_page_index
            if patch.last_position_ms is not None:
                rec.last_position_ms = patch.last_position_ms
            if patch.bookmarked_step_ids is not None:
                rec.bookmarked_step_ids = patch.bookmarked_step_ids
            if patch.view_mode is not None:
                rec.view_mode = patch.view_mode
            await session.commit()
            await session.refresh(rec)
            return SessionResponse(
                session_id=rec.id,
                notebook_id=rec.notebook_id,
                current_page_index=rec.current_page_index,
                last_position_ms=rec.last_position_ms,
                bookmarked_step_ids=rec.bookmarked_step_ids or [],
                view_mode=rec.view_mode,  # type: ignore[arg-type]
            )

    async def save_feedback(
        self,
        *,
        feedback_id: str,
        user_id: Optional[str],
        guest_id: Optional[str],
        category: str,
        rating: int,
        message: str,
        page_context: str,
        notebook_id: Optional[str],
        question_preview: Optional[str],
        contact_email: Optional[str],
        telegram_delivered: bool,
    ) -> None:
        async with self.db.session() as session:
            rec = FeedbackRecord(
                id=feedback_id,
                user_id=user_id,
                guest_id=guest_id,
                category=category,
                rating=rating,
                message=message,
                page_context=page_context,
                notebook_id=notebook_id,
                question_preview=question_preview,
                contact_email=contact_email,
                telegram_delivered=telegram_delivered,
            )
            session.add(rec)
            await session.commit()
