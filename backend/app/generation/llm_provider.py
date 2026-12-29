from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional, Type, TypeVar

from pydantic import BaseModel

from app.core.file_extractor import ExtractedAttachment

T = TypeVar("T", bound=BaseModel)


class LLMProvider(ABC):
    """Abstraction over multimodal LLM reasoning engines (Gemini Helium, mocks, etc.)."""

    @property
    @abstractmethod
    def provider_name(self) -> str:
        ...

    @abstractmethod
    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[T],
        attachments: Optional[List[ExtractedAttachment]] = None,
    ) -> T:
        ...

    @abstractmethod
    async def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        attachments: Optional[List[ExtractedAttachment]] = None,
    ) -> Dict[str, Any]:
        ...
