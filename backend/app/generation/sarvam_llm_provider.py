import base64
import json
import logging
import re
from typing import Any, Dict, List, Optional, Type, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.core.file_extractor import ExtractedAttachment
from app.generation.llm_provider import LLMProvider

T = TypeVar("T", bound=BaseModel)
logger = logging.getLogger(__name__)

_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def _strip_json_fences(text: str) -> str:
    cleaned = (text or "").strip()
    if cleaned.startswith("```"):
        cleaned = _FENCE_RE.sub("", cleaned).strip()
    return cleaned


class SarvamLLMProvider(LLMProvider):
    """
    Sarvam Token Factory OpenAI-compatible Chat Completions provider
    (`POST https://api.sarvam.ai/v2/chat/completions`) supporting `glm5.3-flash`
    and `deepseekv4.1-flash-1017`.
    """

    ENDPOINT = "https://api.sarvam.ai/v2/chat/completions"

    def __init__(
        self,
        api_key: str,
        model_name: str = "glm5.3-flash",
        timeout_seconds: float = 90.0,
    ):
        cleaned_key = (api_key or "").strip().strip('"').strip("'")
        if not cleaned_key:
            raise ValueError("SARVAM_API_KEY is required for Sarvam Token Factory models")
        self._api_key = cleaned_key
        self._model_name = model_name
        self._timeout = timeout_seconds

    @property
    def provider_name(self) -> str:
        return f"sarvam:{self._model_name}"

    def _build_user_content(
        self,
        user_prompt: str,
        attachments: Optional[List[ExtractedAttachment]],
    ):
        if not attachments:
            return user_prompt

        parts: List[Dict[str, Any]] = []
        extracted_docs: List[str] = []
        for att in attachments:
            if att.binary_data is not None and att.mime_type.startswith("image/"):
                b64 = base64.b64encode(att.binary_data).decode("ascii")
                parts.append(
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:{att.mime_type};base64,{b64}"},
                    }
                )
            elif att.extracted_text:
                extracted_docs.append(f"[Attached document: {att.filename}]\n{att.extracted_text}")

        full_text = user_prompt
        if extracted_docs:
            full_text = f"{user_prompt}\n\n" + "\n\n".join(extracted_docs)

        if not parts:
            return full_text

        parts.append({"type": "text", "text": full_text})
        return parts

    async def _chat_completion(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        attachments: Optional[List[ExtractedAttachment]] = None,
        response_schema: Optional[Dict[str, Any]] = None,
        schema_name: str = "NotebookSchema",
    ) -> str:
        headers = {
            "api-subscription-key": self._api_key,
            "Content-Type": "application/json",
        }
        response_format: Dict[str, Any] = (
            {
                "type": "json_schema",
                "json_schema": {
                    "name": schema_name,
                    "strict": False,
                    "schema": response_schema,
                },
            }
            if response_schema is not None
            else {"type": "json_object"}
        )
        payload = {
            "model": self._model_name,
            "messages": [
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": self._build_user_content(user_prompt, attachments),
                },
            ],
            "temperature": 0.25,
            "response_format": response_format,
        }

        async with httpx.AsyncClient(timeout=self._timeout) as client:
            res = await client.post(self.ENDPOINT, json=payload, headers=headers)
            if res.status_code in (400, 422) and response_schema is not None:
                logger.info(
                    "Sarvam %s rejected json_schema (%s); falling back to json_object",
                    self._model_name,
                    res.status_code,
                )
                payload["response_format"] = {"type": "json_object"}
                res = await client.post(self.ENDPOINT, json=payload, headers=headers)
            res.raise_for_status()
            data = res.json()

        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError(f"Sarvam Token Factory ({self._model_name}) returned empty choices")
        content = choices[0].get("message", {}).get("content") or "{}"
        return _strip_json_fences(content)

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[T],
        attachments: Optional[List[ExtractedAttachment]] = None,
    ) -> T:
        schema_dict = response_model.model_json_schema()
        schema_json = json.dumps(schema_dict)
        augmented_system = (
            f"{system_prompt}\n\n"
            f"Return ONLY valid JSON matching this JSON Schema:\n{schema_json}"
        )
        raw_text = await self._chat_completion(
            system_prompt=augmented_system,
            user_prompt=user_prompt,
            attachments=attachments,
            response_schema=schema_dict,
            schema_name=response_model.__name__,
        )
        try:
            return response_model.model_validate_json(raw_text)
        except (ValidationError, json.JSONDecodeError) as first_err:
            logger.warning("Sarvam %s validation failed (%s); retrying once with repair prompt", self._model_name, first_err)
            repaired_text = await self._chat_completion(
                system_prompt=augmented_system,
                user_prompt=(
                    f"Your previous JSON failed schema validation with:\n{first_err}\n\n"
                    f"Fix the JSON and return ONLY valid JSON:\n{raw_text[:6000]}"
                ),
            )
            return response_model.model_validate_json(repaired_text)

    async def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        attachments: Optional[List[ExtractedAttachment]] = None,
    ) -> Dict[str, Any]:
        raw_text = await self._chat_completion(
            system_prompt=f"{system_prompt}\n\nReturn ONLY valid JSON.",
            user_prompt=user_prompt,
            attachments=attachments,
        )
        return json.loads(raw_text or "{}")
