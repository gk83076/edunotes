import json
import logging
from typing import Any, Dict, List, Optional, Type, TypeVar

from pydantic import BaseModel, ValidationError

from app.core.file_extractor import ExtractedAttachment
from app.generation.llm_provider import LLMProvider

T = TypeVar("T", bound=BaseModel)
logger = logging.getLogger(__name__)


class GeminiLLMProvider(LLMProvider):
    """
    Google AI Studio (google-genai) provider configured for Gemini Helium
    with multimodal attachment support (images, PDFs, extracted documents).
    """

    def __init__(self, api_key: str, model_name: str = "gemini-helium"):
        cleaned_key = (api_key or "").strip().strip('"').strip("'")
        if not cleaned_key:
            raise ValueError("GEMINI_API_KEY is required for GeminiLLMProvider")
        from google import genai

        self._client = genai.Client(api_key=cleaned_key)
        self._model_name = model_name

    @property
    def provider_name(self) -> str:
        return self._model_name

    def _build_contents(
        self, user_prompt: str, attachments: Optional[List[ExtractedAttachment]]
    ):
        from google.genai import types

        if not attachments:
            return user_prompt

        parts = []
        extracted_docs = []
        for att in attachments:
            if att.binary_data is not None:
                parts.append(
                    types.Part.from_bytes(
                        data=att.binary_data,
                        mime_type=att.mime_type,
                    )
                )
            elif att.extracted_text:
                extracted_docs.append(f"[Attached document: {att.filename}]\n{att.extracted_text}")

        full_text = user_prompt
        if extracted_docs:
            full_text = f"{user_prompt}\n\n" + "\n\n".join(extracted_docs)
        parts.append(full_text)
        return parts

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[T],
        attachments: Optional[List[ExtractedAttachment]] = None,
    ) -> T:
        from google.genai import types

        contents = self._build_contents(user_prompt, attachments)
        try:
            response = await self._client.aio.models.generate_content(
                model=self._model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    response_schema=response_model,
                    temperature=0.25,
                ),
            )
        except ValueError as exc:
            if "additionalProperties" not in str(exc):
                raise
            # Schemas containing Dict[str, Any] (e.g. VisualOperation.payload) emit additionalProperties,
            # which Gemini Developer API rejects in response_schema; use JSON mode + Pydantic validation.
            schema_json = json.dumps(response_model.model_json_schema())
            response = await self._client.aio.models.generate_content(
                model=self._model_name,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=(
                        f"{system_prompt}\n\n"
                        f"Return ONLY valid JSON matching this JSON Schema:\n{schema_json}"
                    ),
                    response_mime_type="application/json",
                    temperature=0.25,
                ),
            )
        raw_text = response.text or "{}"
        try:
            return response_model.model_validate_json(raw_text)
        except (ValidationError, json.JSONDecodeError) as first_err:
            logger.warning("Gemini %s validation failed (%s); retrying once with repair prompt", self._model_name, first_err)
            repair_resp = await self._client.aio.models.generate_content(
                model=self._model_name,
                contents=(
                    f"Your previous JSON failed schema validation with:\n{first_err}\n\n"
                    f"Fix the JSON and return ONLY valid JSON:\n{raw_text[:6000]}"
                ),
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
            return response_model.model_validate_json(repair_resp.text or "{}")

    async def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        attachments: Optional[List[ExtractedAttachment]] = None,
    ) -> Dict[str, Any]:
        from google.genai import types

        contents = self._build_contents(user_prompt, attachments)
        response = await self._client.aio.models.generate_content(
            model=self._model_name,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                response_mime_type="application/json",
                temperature=0.25,
            ),
        )
        return json.loads(response.text or "{}")
