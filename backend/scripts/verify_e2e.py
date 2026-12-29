"""Live end-to-end verification script against Vite (http://127.0.0.1:5173) + FastAPI + Kokoro."""

import sys
import time
import httpx


def main() -> None:
    base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
    t0 = time.perf_counter()

    r_html = httpx.get(f"{base}/", timeout=10)
    assert r_html.status_code == 200, f"Frontend returned {r_html.status_code}"

    r_health = httpx.get(f"{base}/api/health", timeout=10)
    assert r_health.status_code == 200, f"Health returned {r_health.status_code}"
    print("Health:", r_health.json())

    question = (
        "Let the line x + y = 1 meet the circle x² + y² = 4 at points A and B. "
        "If the line perpendicular to AB and passing through the midpoint of chord AB "
        "intersects the circle at C and D, then find the area of quadrilateral ADBC."
    )
    sub = httpx.post(
        f"{base}/api/questions",
        json={"question": question, "language": "en", "generate_audio": True},
        timeout=15,
    )
    sub.raise_for_status()
    job = sub.json()
    job_id = job["job_id"]

    for _ in range(360):
        if job["status"] in ("completed", "failed"):
            break
        time.sleep(0.5)
        job = httpx.get(f"{base}/api/jobs/{job_id}", timeout=10).json()

    elapsed = time.perf_counter() - t0
    assert job["status"] == "completed", f"Job failed: {job}"

    nb = job["notebook"]
    segs = [s for p in nb["pages"] for s in p["segments"]]
    wav_res = httpx.get(f"{base}{segs[0]['audio_url']}", timeout=10)
    assert wav_res.status_code == 200
    assert wav_res.content[:4] == b"RIFF"

    print(
        f"E2E OK: pages={len(nb['pages'])} segments={len(segs)} "
        f"total_duration_ms={nb['total_duration_ms']} wav_bytes={len(wav_res.content)} "
        f"elapsed_s={elapsed:.2f}"
    )


if __name__ == "__main__":
    main()
