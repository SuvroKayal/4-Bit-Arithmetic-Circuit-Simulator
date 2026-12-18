import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import AISettings  # noqa: E402
from app.services import ai_teaching_service, explanation_cache  # noqa: E402

BASE_PAYLOAD = {
    "circuitId": "full-adder",
    "circuitName": "Full Adder",
    "operation": {
        "stepIndex": 0,
        "operationId": "fa-xor1",
        "stage": "core",
        "gateType": "XOR",
        "svgElementId": "fa-xor1",
        "wireIds": ["wire-a-xor1", "wire-b-xor1"],
        "inputs": {"a": 1, "b": 1},
        "output": {"xor1": 0},
        "dependsOn": [],
        "expression": "A ⊕ B = 1 ⊕ 1 = 0",
    },
    "inputs": {"a": 1, "b": 1, "cin": 0},
    "outputs": {"sum": 0, "cout": 1},
    "level": "standard",
}


def _fake_gemini_ok(text_obj: dict):
    class Resp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"candidates": [{"content": {"parts": [{"text": json.dumps(text_obj)}]}}]}

    return Resp()


def test_cache_hit_miss_and_model_prompt_invalidation(monkeypatch, tmp_path):
    db_path = tmp_path / "ai_cache.db"
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "true")
    monkeypatch.setenv("LUMEN_AI_CACHE_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_AI_CACHE_DB_PATH", str(db_path))
    monkeypatch.setenv("LUMEN_AI_PROMPT_VERSION", "v1")

    calls = {"count": 0}

    def fake_post(_self, _url, **_kwargs):
        calls["count"] += 1
        return _fake_gemini_ok(
            {
                "explanation": f"Call #{calls['count']}",
                "hint": "Check XOR rule.",
                "followUpQuestion": "What if A=0?",
            }
        )

    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_post)
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()

    cfg = AISettings("gemini", "secret-key-not-cached", "gemini-2.5-flash", 3.0, 30)

    # First call -> miss -> Gemini called
    r1 = ai_teaching_service.explain_operation_with_ai(BASE_PAYLOAD, settings=cfg)
    assert r1["source"] == "ai"
    assert r1["explanation"] == "Call #1"
    assert calls["count"] == 1

    # Second identical call -> cache hit -> Gemini NOT called
    r2 = ai_teaching_service.explain_operation_with_ai(BASE_PAYLOAD, settings=cfg)
    assert r2["source"] == "ai"
    assert r2["explanation"] == "Call #1"
    assert calls["count"] == 1

    # Model change invalidates cache
    cfg_v2 = AISettings("gemini", "secret-key-not-cached", "gemini-2.5-pro", 3.0, 30)
    r3 = ai_teaching_service.explain_operation_with_ai(BASE_PAYLOAD, settings=cfg_v2)
    assert r3["explanation"] == "Call #2"
    assert calls["count"] == 2

    # Prompt version change invalidates cache
    monkeypatch.setenv("LUMEN_AI_PROMPT_VERSION", "v2")
    r4 = ai_teaching_service.explain_operation_with_ai(BASE_PAYLOAD, settings=cfg_v2)
    assert r4["explanation"] == "Call #3"
    assert calls["count"] == 3


def test_personalized_context_bypasses_shared_cache(monkeypatch, tmp_path):
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "true")
    monkeypatch.setenv("LUMEN_AI_CACHE_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_AI_CACHE_DB_PATH", str(tmp_path / "ai_cache_pers.db"))

    calls = {"count": 0}

    def fake_post(_self, _url, **_kwargs):
        calls["count"] += 1
        return _fake_gemini_ok(
            {
                "explanation": f"Personalized #{calls['count']}",
                "hint": "Hint",
                "followUpQuestion": "Next?",
            }
        )

    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_post)
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    cfg = AISettings("gemini", "secret-key", "gemini-2.5-flash", 3.0, 30)

    p_a = {**BASE_PAYLOAD, "studentId": "student-a", "studentContext": {"weak": ["carry"]}}
    p_b = {**BASE_PAYLOAD, "studentId": "student-b", "studentContext": {"weak": ["xor"]}}

    r_a = ai_teaching_service.explain_operation_with_ai(p_a, settings=cfg)
    r_b = ai_teaching_service.explain_operation_with_ai(p_b, settings=cfg)
    assert r_a["explanation"] == "Personalized #1"
    assert r_b["explanation"] == "Personalized #2"
    assert calls["count"] == 2


def test_failed_and_incomplete_responses_are_never_cached(monkeypatch, tmp_path):
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "true")
    monkeypatch.setenv("LUMEN_AI_CACHE_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_AI_CACHE_DB_PATH", str(tmp_path / "ai_cache_fail.db"))

    attempts = {"count": 0}

    def flaky_post(_self, _url, **_kwargs):
        attempts["count"] += 1
        if attempts["count"] == 1:
            return _fake_gemini_ok({"explanation": "", "hint": "h", "followUpQuestion": "q"})
        return _fake_gemini_ok({"explanation": "Recovered", "hint": "h", "followUpQuestion": "q"})

    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", flaky_post)
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    cfg = AISettings("gemini", "secret-key", "gemini-2.5-flash", 3.0, 30)

    first = ai_teaching_service.explain_operation_with_ai(BASE_PAYLOAD, settings=cfg)
    assert first["source"] == "deterministic-fallback"

    second = ai_teaching_service.explain_operation_with_ai(BASE_PAYLOAD, settings=cfg)
    assert second["source"] == "ai"
    assert second["explanation"] == "Recovered"


def test_cache_expiration_bounded_eviction_and_concurrency(tmp_path):
    cache = explanation_cache.SQLiteExplanationCache(str(tmp_path / "bounded_cache.db"))

    val = {"explanation": "e1", "hint": "h1", "followUpQuestion": "q1"}
    cache.set("k1", val, ttl_seconds=10, max_entries=10, now=100.0)
    assert cache.get("k1", now=105.0)["explanation"] == "e1"
    # Expired at 111.0
    assert cache.get("k1", now=111.0) is None

    # Bounded eviction (max_entries = 2)
    cache.set("a", {"explanation": "ea", "hint": "h", "followUpQuestion": "q"}, ttl_seconds=60, max_entries=2, now=200.0)
    cache.set("b", {"explanation": "eb", "hint": "h", "followUpQuestion": "q"}, ttl_seconds=60, max_entries=2, now=201.0)
    cache.set("c", {"explanation": "ec", "hint": "h", "followUpQuestion": "q"}, ttl_seconds=60, max_entries=2, now=202.0)
    assert cache.get("a", now=203.0) is None
    assert cache.get("b", now=203.0)["explanation"] == "eb"
    assert cache.get("c", now=203.0)["explanation"] == "ec"

    # Concurrent reads/writes
    def worker(idx: int) -> str:
        c = explanation_cache.SQLiteExplanationCache(str(tmp_path / "concurrent_cache.db"))
        c.set(
            f"k-{idx % 3}",
            {"explanation": f"exp-{idx % 3}", "hint": "h", "followUpQuestion": "q"},
            ttl_seconds=60,
            max_entries=10,
        )
        got = c.get(f"k-{idx % 3}")
        return got["explanation"] if got else ""

    with ThreadPoolExecutor(max_workers=6) as pool:
        outs = list(pool.map(worker, range(12)))
    assert all(o.startswith("exp-") for o in outs)


def test_cache_storage_failure_does_not_break_ai_or_fallback(monkeypatch):
    class BrokenCache:
        def get(self, *_args, **_kwargs):
            raise RuntimeError("Disk I/O failure")

        def set(self, *_args, **_kwargs):
            raise RuntimeError("Disk I/O failure")

    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "true")
    monkeypatch.setattr(ai_teaching_service, "get_explanation_cache", lambda _cfg: BrokenCache())
    monkeypatch.setattr(
        ai_teaching_service.httpx.Client,
        "post",
        lambda *_a, **_kw: _fake_gemini_ok({"explanation": "OK", "hint": "H", "followUpQuestion": "Q"}),
    )
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    cfg = AISettings("gemini", "secret-key", "gemini-2.5-flash", 3.0, 30)

    res = ai_teaching_service.explain_operation_with_ai(BASE_PAYLOAD, settings=cfg)
    assert res["source"] == "ai"
    assert res["explanation"] == "OK"
