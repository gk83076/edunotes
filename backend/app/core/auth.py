import base64
import hashlib
import hmac
import json
import time
from typing import Any, Dict, Optional


def create_access_token(
    *,
    user_id: str,
    email: str,
    secret: str,
    ttl_seconds: int = 60 * 60 * 24 * 14,
) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": int(time.time()) + ttl_seconds,
    }
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(secret.encode("utf-8"), b64_payload.encode("ascii"), hashlib.sha256).digest()
    b64_sig = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{b64_payload}.{b64_sig}"


def decode_access_token(token: str, secret: str) -> Optional[Dict[str, Any]]:
    try:
        parts = token.split(".")
        if len(parts) != 2:
            return None
        b64_payload, b64_sig = parts
        expected_sig = hmac.new(
            secret.encode("utf-8"), b64_payload.encode("ascii"), hashlib.sha256
        ).digest()
        expected_b64_sig = base64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")
        if not hmac.compare_digest(b64_sig, expected_b64_sig):
            return None
        padded = b64_payload + "=" * ((4 - len(b64_payload) % 4) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def verify_google_id_token(credential: str, google_client_id: str) -> Dict[str, Any]:
    """Verifies a Google Identity Services ID token using google-auth."""
    if not google_client_id:
        raise ValueError("GOOGLE_CLIENT_ID is not configured on the backend")

    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    req = google_requests.Request()
    info = id_token.verify_oauth2_token(credential, req, google_client_id)
    if not info.get("sub") or not info.get("email"):
        raise ValueError("Google token missing required subject or email claim")
    return info
