import base64
import io
import zipfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient

from app.audio.sarvam_provider import SarvamBulbulTTSProvider
from app.core.auth import create_access_token, decode_access_token
from app.core.config import Settings
from app.core.file_extractor import process_uploaded_attachment
from app.main import create_app


def _make_wav_bytes(duration_sec: float = 0.8, sr: int = 24000) -> bytes:
    buf = io.BytesIO()
    samples = np.zeros(int(duration_sec * sr), dtype=np.float32)
    sf.write(buf, samples, sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def _make_docx_bytes(paragraph_text: str) -> bytes:
    buf = io.BytesIO()
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body><w:p><w:r><w:t>{paragraph_text}</w:t></w:r></w:p></w:body>"
        "</w:document>"
    )
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("word/document.xml", xml)
    return buf.getvalue()


def test_sarvam_bulbul_v4_flash_payload_and_response():
    wav_b64 = base64.b64encode(_make_wav_bytes(1.0, 24000)).decode("ascii")
    mock_resp = MagicMock()
    mock_resp.json.return_value = {"request_id": "req_123", "audios": [wav_b64]}
    mock_resp.raise_for_status.return_value = None

    with patch("app.audio.sarvam_provider.httpx.Client") as mock_client_cls:
        mock_client = mock_client_cls.return_value.__enter__.return_value
        mock_client.post.return_value = mock_resp

        provider = SarvamBulbulTTSProvider(
            api_key="test-key",
            model="bulbul:v4-flash",
            default_speaker="simran_enhi_customer",
        )
        res = provider.synthesize(
            "Look at x² + y² = 4!",
            language="hinglish",
            speed=0.94,
            pitch=0.08,
            loudness=1.08,
            temperature=0.75,
        )

        assert res.sample_rate == 24000
        assert res.duration_ms == 1000
        assert res.audio_bytes[:4] == b"RIFF"

        _, kwargs = mock_client.post.call_args
        assert kwargs["headers"]["api-subscription-key"] == "test-key"
        body = kwargs["json"]
        assert body["model"] == "bulbul:v4-flash"
        assert body["language_code"] == "hi-IN"
        assert body["speaker"] == "simran_enhi_customer"
        assert body["pace"] == 0.94
        assert body["pitch"] == 0.08
        assert body["temperature"] == 0.75


def test_file_extractor_handles_image_pdf_and_docx():
    img = process_uploaded_attachment("board.png", "image/png", b"\x89PNG\r\n")
    assert img.mime_type == "image/png"
    assert img.binary_data == b"\x89PNG\r\n"

    pdf = process_uploaded_attachment("worksheet.pdf", "application/pdf", b"%PDF-1.4")
    assert pdf.mime_type == "application/pdf"
    assert pdf.binary_data == b"%PDF-1.4"

    docx_bytes = _make_docx_bytes("Find the derivative of x^2 + 3x.")
    doc = process_uploaded_attachment("homework.docx", None, docx_bytes)
    assert "Find the derivative of x^2 + 3x." in (doc.extracted_text or "")


def test_access_token_and_history_upload_flow(tmp_path: Path):
    token = create_access_token(user_id="usr_1", email="student@example.com", secret="sec")
    decoded = decode_access_token(token, "sec")
    assert decoded is not None and decoded["sub"] == "usr_1"
    assert decode_access_token(token, "wrong") is None

    settings = Settings(
        llm_provider="deterministic",
        tts_provider="mock_tone",
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'hist.db'}",
        redis_url="redis://127.0.0.1:6399/0",
        object_storage_dir=tmp_path / "storage",
    )
    app = create_app(settings)

    with TestClient(app) as client:
        headers = {"X-Guest-Id": "guest_abc"}
        upload_res = client.post(
            "/api/questions/upload",
            headers=headers,
            data={"question": "", "language": "en", "generate_audio": "false"},
            files=[("files", ("notes.txt", b"Solve x + y = 1 and x^2 + y^2 = 4", "text/plain"))],
        )
        assert upload_res.status_code == 200
        job = upload_res.json()

        import time
        for _ in range(30):
            if job["status"] == "completed":
                break
            time.sleep(0.05)
            job = client.get(f"/api/jobs/{job['job_id']}").json()

        assert job["status"] == "completed"
        nb_id = job["notebook"]["notebook_id"]
        assert job["notebook"]["attachment_names"] == ["notes.txt"]

        hist = client.get("/api/history", headers=headers).json()
        assert len(hist) == 1
        assert hist[0]["notebook_id"] == nb_id
        assert hist[0]["attachment_names"] == ["notes.txt"]

        del_res = client.delete(f"/api/history/{nb_id}", headers=headers)
        assert del_res.status_code == 200
        assert client.get("/api/history", headers=headers).json() == []
