import asyncio
import logging
import uuid
from typing import Callable, List, Optional

from pydantic import BaseModel, Field

from app.audio.audio_service import AudioService
from app.core.file_extractor import ExtractedAttachment
from app.core.guardrails import (
    SAFETY_SYSTEM_PREAMBLE,
    sanitize_and_validate_notebook,
    validate_question_input,
)
from app.core.observability import get_tracer, record_notebook_generated
from app.generation.llm_provider import LLMProvider
from app.generation.sarvam_llm_provider import SarvamLLMProvider
from app.generation.sync_normalizer import (
    find_written_hinglish_violations,
    normalize_notebook_timing,
    normalize_segment_timing,
)
from app.generation.test_problem_generator import (
    build_test_problem_notebook,
    is_circle_chord_test_problem,
)
from app.schemas.notebook import LanguageMode, ModelChoice, NotebookPage, SolutionMode, StructuredNotebook

logger = logging.getLogger(__name__)

PAGE_TRANSITION_PAUSE_MS = 650


class QuestionUnderstanding(BaseModel):
    problem_statement: str
    domain: str
    givens: List[str] = Field(default_factory=list)
    unknowns: List[str] = Field(default_factory=list)
    hidden_clues: List[str] = Field(
        default_factory=list,
        description="Subtle geometric/algebraic clues a teacher immediately notices.",
    )
    common_pitfalls: List[str] = Field(
        default_factory=list,
        description="Mistakes students often make on this problem.",
    )
    needs_coordinate_diagram: bool = True


class SolutionPlan(BaseModel):
    question_breakdown: str = Field(
        default="",
        description="Detailed plain-language breakdown of every phrase and condition in the question.",
    )
    first_thoughts: str = Field(
        default="",
        description="First thoughts coming to a human teacher's mind: naive approach vs intuitive strategy.",
    )
    intuition_hook: str = ""
    key_insights: List[str] = Field(default_factory=list)
    logical_stages: List[str] = Field(default_factory=list)
    final_answer: str
    verification_steps: List[str] = Field(default_factory=list)


class CombinedPlan(BaseModel):
    problem_statement: str
    domain: str
    givens: List[str] = Field(default_factory=list)
    unknowns: List[str] = Field(default_factory=list)
    hidden_clues: List[str] = Field(default_factory=list)
    common_pitfalls: List[str] = Field(default_factory=list)
    needs_coordinate_diagram: bool = True
    question_breakdown: str = ""
    first_thoughts: str = ""
    intuition_hook: str = ""
    key_insights: List[str] = Field(default_factory=list)
    logical_stages: List[str] = Field(default_factory=list)
    final_answer: str
    verification_steps: List[str] = Field(default_factory=list)


class SolutionGenerationPipeline:
    """
    4-stage human-teacher mathematical pipeline:
      1. Detailed Question Understanding (text + images + PDF + documents)
      2. Intuitive Thought-Process & Strategy Planner (why each step comes to mind)
      3. Expressive Teaching Script & Notebook Planner -> StructuredNotebook
      4. Timeline Sync Normalization & Segmented Audio Synthesis
    """

    def __init__(
        self,
        *,
        llm_provider: Optional[LLMProvider],
        audio_service: AudioService,
        sarvam_api_key: str = "",
    ):
        self.llm_provider = llm_provider
        self.audio_service = audio_service
        self.sarvam_api_key = sarvam_api_key

    def _resolve_llm_provider(self, model_choice: ModelChoice) -> Optional[LLMProvider]:
        if model_choice in ("glm5.3-flash", "deepseekv4.1-flash-1017"):
            return SarvamLLMProvider(
                api_key=self.sarvam_api_key,
                model_name=model_choice,
            )
        return self.llm_provider

    async def generate(
        self,
        *,
        question: str,
        language: LanguageMode = "en",
        solution_mode: SolutionMode = "detailed",
        model_choice: ModelChoice = "default",
        generate_audio: bool = True,
        attachments: Optional[List[ExtractedAttachment]] = None,
        on_stage: Optional[Callable[[str, int, int], None]] = None,
        on_partial_notebook: Optional[Callable[[StructuredNotebook], None]] = None,
    ) -> StructuredNotebook:
        safe_question = validate_question_input(question)
        notebook_id = f"nb_{uuid.uuid4().hex[:12]}"
        attachment_names = [a.filename for a in (attachments or [])]

        if on_stage:
            on_stage("understanding", 15, 0)

        active_llm = self._resolve_llm_provider(model_choice)
        use_deterministic = (
            active_llm is None
            or (not attachments and is_circle_chord_test_problem(safe_question))
        )
        tracer = get_tracer("edunotes.pipeline")

        with tracer.start_as_current_span("pipeline.generate") as span:
            span.set_attribute("edunotes.language", language)
            span.set_attribute("edunotes.mode", "deterministic" if use_deterministic else "llm")

            if use_deterministic:
                if on_stage:
                    on_stage("planning", 45, 0)
                notebook = build_test_problem_notebook(
                    question=safe_question,
                    language=language,
                    notebook_id=notebook_id,
                )
                notebook.attachment_names = attachment_names
            else:
                if solution_mode == "quick":
                    notebook = await self._run_quick_llm(
                        llm_provider=active_llm,
                        question=safe_question,
                        language=language,
                        notebook_id=notebook_id,
                        attachments=attachments,
                        on_stage=on_stage,
                    )
                else:
                    notebook = await self._run_llm_stages(
                        llm_provider=active_llm,
                        question=safe_question,
                        language=language,
                        notebook_id=notebook_id,
                        attachments=attachments,
                        on_stage=on_stage,
                        on_partial_notebook=on_partial_notebook if generate_audio else None,
                        generate_audio=generate_audio,
                    )
                notebook.attachment_names = attachment_names

            notebook = normalize_notebook_timing(notebook)
            notebook = sanitize_and_validate_notebook(notebook)

            if generate_audio:
                if on_stage:
                    on_stage("synthesizing_audio", 65, len(notebook.pages))
                await self._synthesize_and_align_audio(notebook)

            notebook.total_duration_ms = self._compute_total_duration_ms(notebook)
            record_notebook_generated(language, "deterministic" if use_deterministic else "llm")
            if on_stage:
                on_stage("synthesizing_audio", 95, len(notebook.pages))
            return notebook

    async def _run_quick_llm(
        self,
        *,
        llm_provider: LLMProvider,
        question: str,
        language: LanguageMode,
        notebook_id: str,
        attachments: Optional[List[ExtractedAttachment]],
        on_stage: Optional[Callable[[str, int, int], None]],
    ) -> StructuredNotebook:
        if on_stage:
            on_stage("planning", 45, 0)
        lang_instruction = (
            "Write ALL written notebook text in 100% pure English. ONLY `narration_text` may use light "
            "Hindi connectors, and you MUST write every Hindi word in Devanagari script (NOT Romanized Hindi): "
            "WRONG: 'Ab hum x nikalte hain' | RIGHT: 'अब हम x निकालते हैं'. Keep all math terms in English Latin script."
            if language == "hinglish"
            else "Keep narration concise, direct, and clear."
        )
        notebook = await llm_provider.generate_structured(
            system_prompt=(
                f"{SAFETY_SYSTEM_PREAMBLE}\n"
                "You are EduNotes in QUICK SOLUTION mode. Generate a concise, point-to-point `StructuredNotebook` "
                "with 2 to 3 pages. Do NOT include real-world analogies, stories, or lengthy intuition hooks—go "
                "straight to the given equation/conditions, exact algebraic/geometric steps, and final verified answer. "
                "Keep segments short and aligned with `operations` and `attention_cues`.\n"
                "SPOKEN MATH RULE (STRICT): In `narration_text`, NEVER use math symbols, Unicode math characters, or LaTeX "
                "(no +, -, =, ×, ÷, ², ³, √, ⊥, ∥, ∠, △, π, θ, ≤, ≥, ≠, /, ^, \\frac). Always spell out how every symbol "
                "is pronounced in plain English (e.g., 'x squared plus y squared equals 4', 'square root of 14', "
                "'A B is perpendicular to C D', '5 over 2').\n"
                "DIAGRAM RULE (DIRECT SVG ONLY): Whenever you include a `draw_diagram` operation, ALWAYS provide a clean, "
                "self-contained `<svg viewBox=\"0 0 400 300\" xmlns=\"http://www.w3.org/2000/svg\">...</svg>` in `svg` "
                "with `id=\"...\"` attributes on key elements (e.g., `id=\"point_A\"`, `id=\"segment_AB\"`). Do NOT use `diagram_elements`.\n"
                f"{lang_instruction}"
            ),
            user_prompt=f"Notebook ID: {notebook_id}\nLanguage: {language}\nQuestion:\n{question}",
            response_model=StructuredNotebook,
            attachments=attachments,
        )
        notebook.notebook_id = notebook_id
        notebook.language = language
        notebook.question = notebook.question or question
        return notebook

    async def _run_llm_stages(
        self,
        *,
        llm_provider: LLMProvider,
        question: str,
        language: LanguageMode,
        notebook_id: str,
        attachments: Optional[List[ExtractedAttachment]],
        on_stage: Optional[Callable[[str, int, int], None]],
        on_partial_notebook: Optional[Callable[[StructuredNotebook], None]] = None,
        generate_audio: bool = True,
    ) -> StructuredNotebook:
        # Stage 1+2 (Merged): Detailed Question Understanding + Intuitive Thought-Process Plan
        plan = await llm_provider.generate_structured(
            system_prompt=(
                f"{SAFETY_SYSTEM_PREAMBLE}\n"
                "You are an extraordinary, patient mathematics teacher sitting beside a student with a blank notebook. "
                "Read the student's question and any attached images, PDFs, or documents. "
                "Extract the exact problem statement, domain, givens, unknowns, hidden clues, and common pitfalls. "
                "Do NOT jump into mechanical algebra: explain the question in plain words, articulate the first thoughts "
                "that come to a teacher's mind (naive brute-force vs. clean intuition), and design 4 to 6 logical, "
                "self-contained teaching stages (`logical_stages`) where Stage 1 unpacks the question & initial thought "
                "process and the final stage verifies the answer with a memorable takeaway."
            ),
            user_prompt=f"User prompt:\n{question}",
            response_model=CombinedPlan,
            attachments=attachments,
        )

        if on_stage:
            on_stage("planning", 40, 0)

        stages = plan.logical_stages or [
            "Understanding the Question & Initial Thought Process",
            "Developing the Core Mathematical Insight",
            "Step-by-Step Solution",
            "Verification & Key Takeaway",
        ]
        total_pages = len(stages)

        # Stage 3: Parallel Per-Page Notebook Generation
        lang_instruction = (
            "LANGUAGE RULE (HINGLISH MODE — STRICT):\n"
            "1) ALL WRITTEN CONTENT on the notebook (page title, stage_goal, write_heading text, reveal_text text, "
            "callout_note title/text, render_equation label/caption, box_result caption, attention_cues labels) MUST BE 100% PURE ENGLISH.\n"
            "2) ONLY `narration_text` (spoken voice) may weave in light, friendly conversational Hindi connectors "
            "to explain intuition clearly — and you MUST write EVERY Hindi word in **Devanagari script** (NEVER Romanized "
            "Hindi like 'chaliye' or 'dekho'): WRONG: 'Chaliye ab equation solve karte hain' | "
            "RIGHT: 'चलिए अब equation solve करते हैं'.\n"
            "3) ALL mathematical terms and subject terminology inside BOTH written content AND Hinglish `narration_text` "
            "MUST stay strictly in English Latin script (e.g., chord, perpendicular bisector, radius, origin, midpoint)."
            if language == "hinglish"
            else "LANGUAGE RULE (ENGLISH MODE): Write warm, intuitive, conversational teacher narration with "
            "natural curiosity hooks and rhetorical check-ins ('Notice why...', 'Ask yourself what comes to mind next')."
        )

        page_system_prompt = (
            f"{SAFETY_SYSTEM_PREAMBLE}\n"
            "You are EduNotes, an interactive human mathematics notebook author. Generate ONE focused, deeply intuitive "
            "`NotebookPage` JSON for the assigned stage.\n\n"
            "RULES:\n"
            "- SPOKEN MATH RULE (STRICT): In `narration_text`, NEVER use math symbols, Unicode math characters, or LaTeX "
            "(no +, -, =, ×, ÷, ², ³, √, ⊥, ∥, ∠, △, π, θ, ≤, ≥, ≠, /, ^, \\frac). Always write out every symbol "
            "explicitly as it is pronounced in English (e.g., 'x squared plus y squared equals 4', 'square root of 14', "
            "'A B is perpendicular to C D', '5 over 2', 'angle A B C'). Keep LaTeX/symbols only in written notebook fields.\n"
            "- Keep every NarrationSegment short and tightly focused (1-2 spoken sentences matching ONLY the 1-3 visual "
            "operations inside that segment).\n"
            "- Estimate `audio_duration_ms` realistically (~380 ms per word) and space `operations[].start_offset_ms` + "
            "`duration_ms` evenly across `0..audio_duration_ms` with matching `attention_cues` (point_at, trace_path, "
            "spotlight, trace_highlight) pointing directly at active semantic_ids.\n"
            "- DIAGRAM RULE (DIRECT SVG ONLY): For every `draw_diagram` operation, ALWAYS output a clean, self-contained "
            "`<svg viewBox=\"0 0 400 300\" xmlns=\"http://www.w3.org/2000/svg\">...</svg>` string in `svg` with `id=\"...\"` "
            "attributes on key elements (e.g., `id=\"point_A\"`, `id=\"segment_AB\"`, `id=\"circle_O\"`). Do NOT use `diagram_elements` or `bounds`/`primitives`.\n"
            "- Set expressive `expression` per segment (`tone_style`: warm_intro | curious | clear_step | aha_moment | "
            "takeaway; `pace`: 0.82-0.96; `pitch`: -0.15 to +0.15; `loudness`: 0.95-1.15; `temperature`: 0.50-0.80).\n"
            "- STRICT ENUMS: `operations[].op_type` MUST be one of `write_heading | reveal_text | render_equation | "
            "draw_diagram | highlight_equation | underline_expression | circle_value | connect_arrow | callout_note | "
            "box_result`. `attention_cues[].gesture` MUST ONLY be one of `point_at | trace_path | spotlight | "
            "connect_arrow | trace_highlight`.\n\n"
            f"{lang_instruction}"
        )

        async def _generate_page(idx: int, stage_title: str) -> NotebookPage:
            page_num = idx + 1
            page_prompt = (
                f"Generate Page {page_num} of {total_pages} (`page_id`: 'page_{page_num}', `page_number`: {page_num}).\n"
                f"Assigned Stage: {stage_title}\n"
                f"Problem Statement: {plan.problem_statement}\n"
                f"Question Breakdown: {plan.question_breakdown}\n"
                f"Teacher's First Thoughts: {plan.first_thoughts}\n"
                f"Givens: {plan.givens}\n"
                f"Unknowns: {plan.unknowns}\n"
                f"Hidden clues: {plan.hidden_clues}\n"
                f"Common pitfalls: {plan.common_pitfalls}\n"
                f"Intuition hook: {plan.intuition_hook}\n"
                f"Key insights: {plan.key_insights}\n"
                f"All Stages Outline: {stages}\n"
                f"Final answer: {plan.final_answer}\n"
                f"Verification: {plan.verification_steps}"
            )
            page = await llm_provider.generate_structured(
                system_prompt=page_system_prompt,
                user_prompt=page_prompt,
                response_model=NotebookPage,
            )
            page.page_id = f"page_{page_num}"
            page.page_number = page_num

            if idx == 0 and on_partial_notebook is not None:
                partial_nb = StructuredNotebook(
                    notebook_id=notebook_id,
                    language=language,
                    question=plan.problem_statement or question,
                    givens=plan.givens,
                    unknowns=plan.unknowns,
                    final_answer=plan.final_answer,
                    verification_steps=plan.verification_steps,
                    pages=[page.model_copy(deep=True)],
                )
                partial_nb = normalize_notebook_timing(partial_nb)
                partial_nb = sanitize_and_validate_notebook(partial_nb)
                if generate_audio:
                    await self._synthesize_and_align_audio(partial_nb)
                partial_nb.total_duration_ms = self._compute_total_duration_ms(partial_nb)
                on_partial_notebook(partial_nb)

            return page

        pages = await asyncio.gather(
            *[_generate_page(idx, stg) for idx, stg in enumerate(stages)]
        )

        notebook = StructuredNotebook(
            notebook_id=notebook_id,
            language=language,
            question=plan.problem_statement or question,
            givens=plan.givens,
            unknowns=plan.unknowns,
            final_answer=plan.final_answer,
            verification_steps=plan.verification_steps,
            pages=list(pages),
        )
        if language == "hinglish":
            violations = find_written_hinglish_violations(notebook)
            if violations:
                logger.warning("Detected non-English tokens in Hinglish written fields: %s", violations[:5])
        return notebook

    async def _synthesize_and_align_audio(self, notebook: StructuredNotebook) -> None:
        """
        Synthesizes expressive audio per segment concurrently (bounded to 6 workers)
        and aligns visual operations & cues to true measured audio duration.
        """
        loop = asyncio.get_running_loop()
        sem = asyncio.Semaphore(6)

        async def _synth_segment(seg) -> None:
            expr = seg.expression
            async with sem:
                asset = await loop.run_in_executor(
                    None,
                    lambda t=seg.narration_text, lang=notebook.language, e=expr: (
                        self.audio_service.get_or_create_segment_audio(
                            t,
                            language=lang,
                            pace=round(max(0.75, min(1.0, e.pace * 0.92)), 2),
                            pitch=e.pitch,
                            loudness=e.loudness,
                            temperature=e.temperature,
                        )
                    ),
                )
            normalize_segment_timing(seg, target_duration_ms=max(500, asset.duration_ms))
            seg.audio_url = asset.audio_url

        tasks = [
            _synth_segment(seg)
            for page in notebook.pages
            for seg in page.segments
        ]
        if tasks:
            await asyncio.gather(*tasks)

    @staticmethod
    def _compute_total_duration_ms(notebook: StructuredNotebook) -> int:
        total = 0
        for idx, page in enumerate(notebook.pages):
            for seg in page.segments:
                max_op_end = max(
                    (op.start_offset_ms + op.duration_ms for op in seg.operations),
                    default=0,
                )
                total += max(seg.audio_duration_ms, max_op_end, 1400)
            if idx < len(notebook.pages) - 1:
                total += PAGE_TRANSITION_PAUSE_MS
        return total
