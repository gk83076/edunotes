import io
import zipfile
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

from app.core.guardrails import validate_attachment_security


IMAGE_MIME_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}

TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".tex"}


@dataclass(frozen=True)
class ExtractedAttachment:
    filename: str
    mime_type: str
    binary_data: Optional[bytes] = None
    extracted_text: Optional[str] = None


def extract_docx_text(raw_bytes: bytes) -> str:
    """Extracts plain text paragraphs from a .docx archive without extra dependencies."""
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        if "word/document.xml" not in zf.namelist():
            return ""
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    paragraphs: List[str] = []
    for p in root.iter():
        if p.tag.endswith("}p"):
            texts = [t.text for t in p.iter() if t.tag.endswith("}t") and t.text]
            line = "".join(texts).strip()
            if line:
                paragraphs.append(line)
    return "\n".join(paragraphs)


def process_uploaded_attachment(
    filename: str,
    content_type: Optional[str],
    raw_bytes: bytes,
    *,
    max_file_bytes: int = 20 * 1024 * 1024,
) -> ExtractedAttachment:
    validate_attachment_security(
        filename,
        content_type,
        raw_bytes,
        max_file_bytes=max_file_bytes,
    )
    ext = Path(filename).suffix.lower()
    mime = (content_type or "").lower()

    if ext in IMAGE_MIME_TYPES or mime.startswith("image/"):
        resolved_mime = IMAGE_MIME_TYPES.get(ext, mime or "image/png")
        return ExtractedAttachment(
            filename=filename,
            mime_type=resolved_mime,
            binary_data=raw_bytes,
        )

    if ext == ".pdf" or mime == "application/pdf":
        return ExtractedAttachment(
            filename=filename,
            mime_type="application/pdf",
            binary_data=raw_bytes,
        )

    if ext == ".docx" or "wordprocessingml" in mime:
        text = extract_docx_text(raw_bytes)
        return ExtractedAttachment(
            filename=filename,
            mime_type="text/plain",
            extracted_text=text,
        )

    if ext in TEXT_EXTENSIONS or mime.startswith("text/"):
        text = raw_bytes.decode("utf-8", errors="replace").strip()
        return ExtractedAttachment(
            filename=filename,
            mime_type="text/plain",
            extracted_text=text,
        )

    # Fallback: treat unknown docs as UTF-8 text if readable, else binary
    try:
        decoded = raw_bytes.decode("utf-8")
        return ExtractedAttachment(
            filename=filename,
            mime_type="text/plain",
            extracted_text=decoded.strip(),
        )
    except UnicodeDecodeError:
        return ExtractedAttachment(
            filename=filename,
            mime_type=mime or "application/octet-stream",
            binary_data=raw_bytes,
        )
