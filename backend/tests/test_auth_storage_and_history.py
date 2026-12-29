from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.audio.audio_service import AudioService
from app.audio.kokoro_provider import MockToneTTSProvider
from app.core.auth import create_access_token, decode_access_token
from app.core.config import Settings
from app.main import create_app
from app.storage.object_storage import LocalObjectStorage


def test_object_storage_blocks_path_traversal_and_persists(tmp_path: Path):
    storage = LocalObjectStorage(tmp_path / "storage", "/storage")
    url = storage.put_bytes("audio/voice/sample.wav", b"RIFF0000", "audio/wav")
    assert url == "/storage/audio/voice/sample.wav"
    assert storage.exists("audio/voice/sample.wav")
    assert storage.get_bytes("audio/voice/sample.wav") == b"RIFF0000"

    # Explicit traversal attempt is rejected loudly with ValueError
    with pytest.raises(ValueError):
        storage.put_bytes("../../etc/passwd.txt", b"unsafe", "text/plain")
    with pytest.raises(ValueError):
        storage.put_bytes("/abs/path/evil.txt", b"unsafe", "text/plain")


def test_audio_service_cache_key_accounts_for_expression(tmp_path: Path):
    storage = LocalObjectStorage(tmp_path / "storage", "/storage")
    settings = Settings(tts_provider="mock_tone", object_storage_dir=tmp_path / "storage")
    service = AudioService(MockToneTTSProvider(), storage, settings)

    k1 = service.build_cache_key("Hello", "simran", "en", pace=1.0, pitch=0.0, loudness=1.0, temperature=0.65)
    k2 = service.build_cache_key("Hello", "simran", "en", pace=0.92, pitch=0.1, loudness=1.1, temperature=0.78)
    assert k1 != k2


def test_google_auth_and_multi_user_history_isolation(tmp_path: Path):
    settings = Settings(
        llm_provider="deterministic",
        tts_provider="mock_tone",
        google_client_id="client-123.apps.googleusercontent.com",
        auth_secret="super-secret-signing-key",
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'auth_iso.db'}",
        redis_url="redis://127.0.0.1:6399/0",
        object_storage_dir=tmp_path / "storage",
    )
    app = create_app(settings)

    with TestClient(app) as client:
        cfg = client.get("/api/auth/config").json()
        assert cfg["google_enabled"] is True

        # Sign in User A and User B via mocked Google OAuth verification
        with patch("app.api.routes.verify_google_id_token") as mock_verify:
            mock_verify.return_value = {
                "sub": "google_sub_a",
                "email": "alice@example.com",
                "name": "Alice",
                "picture": "https://example.com/a.png",
            }
            res_a = client.post("/api/auth/google", json={"credential": "dummy.google.token.a"})
            assert res_a.status_code == 200
            token_a = res_a.json()["access_token"]

            mock_verify.return_value = {
                "sub": "google_sub_b",
                "email": "bob@example.com",
                "name": "Bob",
                "picture": None,
            }
            res_b = client.post("/api/auth/google", json={"credential": "dummy.google.token.b"})
            assert res_b.status_code == 200
            token_b = res_b.json()["access_token"]

        # Verify /api/auth/me works with valid token and rejects expired token
        me_a = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_a}"})
        assert me_a.status_code == 200 and me_a.json()["email"] == "alice@example.com"

        expired = create_access_token(user_id="usr_x", email="x@example.com", secret="super-secret-signing-key", ttl_seconds=-10)
        assert decode_access_token(expired, "super-secret-signing-key") is None
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401

        # Alice creates a notebook
        q_res = client.post(
            "/api/questions",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "question": "Let the line x + y = 1 meet x^2 + y^2 = 4 at A and B with perpendicular bisector C D, find area ADBC",
                "language": "en",
                "generate_audio": False,
            },
        )
        assert q_res.status_code == 200
        job_id = q_res.json()["job_id"]
        import time
        job = q_res.json()
        for _ in range(30):
            if job["status"] == "completed":
                break
            time.sleep(0.05)
            job = client.get(f"/api/jobs/{job_id}").json()
        nb_a_id = job["notebook"]["notebook_id"]

        # Bob cannot delete Alice's notebook
        del_by_bob = client.delete(
            f"/api/history/{nb_a_id}",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert del_by_bob.status_code == 404

        # Bob sees empty history, Alice sees her notebook
        assert client.get("/api/history", headers={"Authorization": f"Bearer {token_b}"}).json() == []
        alice_hist = client.get("/api/history", headers={"Authorization": f"Bearer {token_a}"}).json()
        assert len(alice_hist) == 1 and alice_hist[0]["notebook_id"] == nb_a_id

        # If Bob submits the same question, cache hit clones history entry cleanly for Bob
        q_bob = client.post(
            "/api/questions",
            headers={"Authorization": f"Bearer {token_b}"},
            json={
                "question": "Let the line x + y = 1 meet x^2 + y^2 = 4 at A and B with perpendicular bisector C D, find area ADBC",
                "language": "en",
                "generate_audio": False,
            },
        ).json()
        assert q_bob["status"] == "completed"
        bob_hist = client.get("/api/history", headers={"Authorization": f"Bearer {token_b}"}).json()
        assert len(bob_hist) == 1
        assert bob_hist[0]["notebook_id"] != nb_a_id
