import asyncio
import logging
import uuid
from typing import List, Optional

from fastapi import APIRouter, File, Form, Header, HTTPException, Request, UploadFile

from app.core.auth import create_access_token, decode_access_token, verify_google_id_token
from app.core.file_extractor import ExtractedAttachment, process_uploaded_attachment
from app.core.guardrails import (
    GuardrailViolation,
    normalize_safe_text,
    validate_feedback_input,
    validate_question_input,
    validate_upload_batch,
)
from app.core.observability import record_feedback_submitted, record_guardrail_block
from app.core.rate_limiter import enforce_rate_limit
from app.schemas.notebook import (
    AuthResponse,
    FeedbackCreateRequest,
    FeedbackResponse,
    GoogleAuthRequest,
    HistoryItem,
    LanguageMode,
    ModelChoice,
    QuestionJobResponse,
    QuestionSubmitRequest,
    SessionResponse,
    SessionUpdateRequest,
    SolutionMode,
    StructuredNotebook,
    UserProfile,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["edunotes"])


def _extract_user_id(authorization: Optional[str], auth_secret: str) -> Optional[str]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token, auth_secret)
    return str(payload["sub"]) if payload and payload.get("sub") else None


@router.get("/health")
async def health(request: Request):
    settings = request.app.state.settings
    return {
        "status": "ok",
        "app": settings.app_name,
        "narration_ready": True,
        "google_auth_enabled": bool(settings.google_client_id),
    }


@router.get("/auth/config")
async def auth_config(request: Request):
    settings = request.app.state.settings
    return {
        "google_enabled": bool(settings.google_client_id),
        "google_client_id": settings.google_client_id or "",
    }


@router.post("/auth/google", response_model=AuthResponse)
async def google_sign_in(payload: GoogleAuthRequest, request: Request):
    settings = request.app.state.settings
    await enforce_rate_limit(request, scope="auth", limit=settings.rate_limit_auth_per_min)
    notebook_service = request.app.state.notebook_service
    try:
        info = verify_google_id_token(payload.credential, settings.google_client_id)
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid Google credential: {exc}") from exc

    user = await notebook_service.upsert_google_user(
        google_sub=str(info["sub"]),
        email=str(info["email"]),
        name=str(info.get("name") or info["email"].split("@")[0]),
        picture_url=info.get("picture"),
    )
    token = create_access_token(
        user_id=user.user_id,
        email=user.email,
        secret=settings.auth_secret,
    )
    return AuthResponse(access_token=token, user=user)


@router.get("/auth/me", response_model=UserProfile)
async def auth_me(
    request: Request,
    authorization: Optional[str] = Header(default=None),
):
    settings = request.app.state.settings
    user_id = _extract_user_id(authorization, settings.auth_secret)
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")
    user = await request.app.state.notebook_service.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


@router.get("/history", response_model=List[HistoryItem])
async def list_history(
    request: Request,
    authorization: Optional[str] = Header(default=None),
    x_guest_id: Optional[str] = Header(default=None),
):
    settings = request.app.state.settings
    user_id = _extract_user_id(authorization, settings.auth_secret)
    return await request.app.state.notebook_service.list_history(
        user_id=user_id,
        guest_id=x_guest_id,
    )


@router.delete("/history/{notebook_id}")
async def delete_history_item(
    notebook_id: str,
    request: Request,
    authorization: Optional[str] = Header(default=None),
    x_guest_id: Optional[str] = Header(default=None),
):
    settings = request.app.state.settings
    user_id = _extract_user_id(authorization, settings.auth_secret)
    deleted = await request.app.state.notebook_service.delete_history_item(
        notebook_id,
        user_id=user_id,
        guest_id=x_guest_id,
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="History item not found")
    return {"deleted": True, "notebook_id": notebook_id}


async def _enqueue_question_job(
    *,
    request: Request,
    question: str,
    language: LanguageMode,
    solution_mode: SolutionMode = "detailed",
    model_choice: ModelChoice = "default",
    generate_audio: bool,
    attachments: List[ExtractedAttachment],
    user_id: Optional[str],
    guest_id: Optional[str],
) -> QuestionJobResponse:
    notebook_service = request.app.state.notebook_service
    job_store = request.app.state.job_store
    pipeline = request.app.state.pipeline

    question_id = f"q_{uuid.uuid4().hex[:10]}"
    job_id = f"job_{uuid.uuid4().hex[:12]}"
    attachment_names = [a.filename for a in attachments]

    initial_job = QuestionJobResponse(
        job_id=job_id,
        question_id=question_id,
        status="queued",
        progress_pct=5,
        pages_ready=0,
    )
    await job_store.set_job(initial_job)

    async def _run_job():
        current = initial_job

        def on_stage(stage: str, pct: int, pages_ready: int):
            if stage == "completed":
                return
            current.status = stage  # type: ignore[assignment]
            current.progress_pct = pct
            current.pages_ready = pages_ready
            asyncio.create_task(job_store.set_job(current))

        def on_partial_notebook(partial_nb: StructuredNotebook):
            partial_job = QuestionJobResponse(
                job_id=job_id,
                question_id=question_id,
                notebook_id=partial_nb.notebook_id,
                status="partial_ready",
                progress_pct=60,
                pages_ready=len(partial_nb.pages),
                notebook=partial_nb,
            )
            asyncio.create_task(job_store.set_job(partial_job))

        try:
            notebook = await pipeline.generate(
                question=question,
                language=language,
                solution_mode=solution_mode,
                model_choice=model_choice,
                generate_audio=generate_audio,
                attachments=attachments,
                on_stage=on_stage,
                on_partial_notebook=on_partial_notebook,
            )
            await notebook_service.save_generated_notebook(
                question_id=question_id,
                question_text=question,
                notebook=notebook,
                user_id=user_id,
                guest_id=guest_id,
                attachment_names=attachment_names,
            )
            completed = QuestionJobResponse(
                job_id=job_id,
                question_id=question_id,
                notebook_id=notebook.notebook_id,
                status="completed",
                progress_pct=100,
                pages_ready=len(notebook.pages),
                notebook=notebook,
            )
            await job_store.set_job(completed)
        except Exception as exc:
            logger.exception("Generation job %s failed", job_id)
            failed = QuestionJobResponse(
                job_id=job_id,
                question_id=question_id,
                status="failed",
                progress_pct=current.progress_pct,
                error=str(exc),
            )
            await job_store.set_job(failed)

    asyncio.create_task(_run_job())
    return initial_job


@router.post("/questions", response_model=QuestionJobResponse)
async def submit_question(
    payload: QuestionSubmitRequest,
    request: Request,
    authorization: Optional[str] = Header(default=None),
    x_guest_id: Optional[str] = Header(default=None),
):
    settings = request.app.state.settings
    user_id = _extract_user_id(authorization, settings.auth_secret)
    await enforce_rate_limit(
        request,
        scope="questions",
        limit=settings.rate_limit_questions_per_min,
        user_id=user_id,
    )
    try:
        safe_question = validate_question_input(payload.question)
    except GuardrailViolation as exc:
        record_guardrail_block(exc.category)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    return await _enqueue_question_job(
        request=request,
        question=safe_question,
        language=payload.language,
        solution_mode=payload.solution_mode,
        model_choice=payload.model_choice,
        generate_audio=payload.generate_audio,
        attachments=[],
        user_id=user_id,
        guest_id=x_guest_id,
    )


@router.post("/questions/upload", response_model=QuestionJobResponse)
async def submit_multimodal_question(
    request: Request,
    question: str = Form(default=""),
    language: LanguageMode = Form(default="en"),
    solution_mode: SolutionMode = Form(default="detailed"),
    model_choice: ModelChoice = Form(default="default"),
    generate_audio: bool = Form(default=True),
    files: List[UploadFile] = File(default=[]),
    authorization: Optional[str] = Header(default=None),
    x_guest_id: Optional[str] = Header(default=None),
):
    settings = request.app.state.settings
    user_id = _extract_user_id(authorization, settings.auth_secret)
    await enforce_rate_limit(
        request,
        scope="questions",
        limit=settings.rate_limit_questions_per_min,
        user_id=user_id,
    )

    try:
        validate_upload_batch(len(files), max_files=settings.max_upload_files)
        safe_question = validate_question_input(question, allow_empty=True)
    except GuardrailViolation as exc:
        record_guardrail_block(exc.category)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    extracted: List[ExtractedAttachment] = []
    for f in files:
        raw = await f.read()
        try:
            extracted.append(
                process_uploaded_attachment(
                    f.filename or "attachment",
                    f.content_type,
                    raw,
                    max_file_bytes=settings.max_upload_file_bytes,
                )
            )
        except GuardrailViolation as exc:
            record_guardrail_block(exc.category)
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    effective_question = safe_question
    if not effective_question and not extracted:
        raise HTTPException(status_code=422, detail="Provide a question or attach at least one file.")
    if not effective_question:
        names = ", ".join(a.filename for a in extracted)
        effective_question = f"Solve and explain the mathematics problem in the attached file(s): {names}"

    return await _enqueue_question_job(
        request=request,
        question=effective_question,
        language=language,
        solution_mode=solution_mode,
        model_choice=model_choice,
        generate_audio=generate_audio,
        attachments=extracted,
        user_id=user_id,
        guest_id=x_guest_id,
    )


@router.get("/jobs/{job_id}", response_model=QuestionJobResponse)
async def get_job_status(job_id: str, request: Request):
    job = await request.app.state.job_store.get_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/notebooks/{notebook_id}", response_model=StructuredNotebook)
async def get_notebook(notebook_id: str, request: Request):
    notebook = await request.app.state.notebook_service.get_notebook(notebook_id)
    if notebook is None:
        raise HTTPException(status_code=404, detail="Notebook not found")
    return notebook


@router.get("/notebooks/{notebook_id}/session", response_model=SessionResponse)
async def get_notebook_session(notebook_id: str, request: Request):
    notebook = await request.app.state.notebook_service.get_notebook(notebook_id)
    if notebook is None:
        raise HTTPException(status_code=404, detail="Notebook not found")
    return await request.app.state.notebook_service.get_or_create_session(notebook_id)


@router.patch("/sessions/{session_id}", response_model=SessionResponse)
async def update_session(session_id: str, patch: SessionUpdateRequest, request: Request):
    updated = await request.app.state.notebook_service.update_session(session_id, patch)
    if updated is None:
        raise HTTPException(status_code=404, detail="Session not found")
    return updated


@router.post("/feedback", response_model=FeedbackResponse)
async def submit_feedback(
    payload: FeedbackCreateRequest,
    request: Request,
    authorization: Optional[str] = Header(default=None),
    x_guest_id: Optional[str] = Header(default=None),
):
    settings = request.app.state.settings
    user_id = _extract_user_id(authorization, settings.auth_secret)
    await enforce_rate_limit(
        request,
        scope="feedback",
        limit=settings.rate_limit_feedback_per_min,
        user_id=user_id,
    )

    try:
        safe_message = validate_feedback_input(payload.message, payload.category, payload.rating)
    except GuardrailViolation as exc:
        record_guardrail_block(exc.category)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    safe_email = normalize_safe_text(payload.contact_email or "")[:256] or None
    safe_preview = normalize_safe_text(payload.question_preview or "")[:300] or None
    feedback_id = f"fb_{uuid.uuid4().hex[:12]}"

    user_label = None
    if user_id:
        user_profile = await request.app.state.notebook_service.get_user_by_id(user_id)
        if user_profile:
            user_label = f"{user_profile.name} ({user_profile.email})"
    elif x_guest_id:
        user_label = f"Guest ({x_guest_id})"

    telegram_service = request.app.state.telegram_service
    delivered = await telegram_service.send_feedback(
        feedback_id=feedback_id,
        category=payload.category,
        rating=payload.rating,
        message=safe_message,
        page_context=payload.page_context,
        notebook_id=payload.notebook_id,
        question_preview=safe_preview,
        user_label=user_label,
        contact_email=safe_email,
    )

    await request.app.state.notebook_service.save_feedback(
        feedback_id=feedback_id,
        user_id=user_id,
        guest_id=x_guest_id,
        category=payload.category,
        rating=payload.rating,
        message=safe_message,
        page_context=payload.page_context,
        notebook_id=payload.notebook_id,
        question_preview=safe_preview,
        contact_email=safe_email,
        telegram_delivered=delivered,
    )
    record_feedback_submitted(payload.category, delivered)

    status_msg = (
        "Thank you! Your feedback has been sent directly to the creator."
        if delivered
        else "Thank you! Your feedback has been saved."
    )
    return FeedbackResponse(
        feedback_id=feedback_id,
        saved=True,
        telegram_delivered=delivered,
        status_message=status_msg,
    )
