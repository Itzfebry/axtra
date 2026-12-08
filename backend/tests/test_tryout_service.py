"""Tests for the Tryout SKD service: bank, start snapshot, grading, timer."""

from __future__ import annotations

import asyncio

from app.services.tryout_service import (
    TRYOUT_COMPOSITION,
    TRYOUT_PASSING,
    TryoutService,
)
from tests.fake_supabase import FakeClient


class FakeLLM:
    def __init__(self, reply: str) -> None:
        self.reply = reply
        self.requests: list = []

    async def complete(self, request):  # noqa: ANN001 - mirrors LLMProvider
        self.requests.append(request)
        return self.reply, None


USER = "00000000-0000-0000-0000-000000000001"


def _seed_bank(client: FakeClient, *, answer: int = 0) -> None:
    rows = []
    for section, need in TRYOUT_COMPOSITION.items():
        for i in range(need):
            rows.append(
                {
                    "user_id": USER,
                    "section": section,
                    "question": f"{section.upper()} Q{i + 1}",
                    "options": ["a", "b", "c", "d", "e"],
                    "answer": answer,
                    "explanation": "karena benar",
                }
            )
    client.seed("tryout_questions", rows)


def test_generate_bank_adds_questions() -> None:
    async def run() -> None:
        client = FakeClient()
        service = TryoutService(client)  # type: ignore[arg-type]
        reply = (
            '[{"question":"Sila ke-1?","options":["Ketuhanan","Kemanusiaan",'
            '"Persatuan"],"answer":0,"explanation":"Sila 1."},'
            '{"question":"Sila ke-2?","options":["Ketuhanan","Kemanusiaan",'
            '"Persatuan"],"answer":1,"explanation":"Sila 2."}]'
        )
        added, total = await service.generate(
            USER, "twk", 2, FakeLLM(reply), "m"  # type: ignore[arg-type]
        )
        assert added == 2
        assert total == 2
        counts = await service.bank_counts(USER)
        assert counts["twk"] == 2
        assert counts["tiu"] == 0

    asyncio.run(run())


def test_start_requires_full_composition() -> None:
    async def run() -> None:
        client = FakeClient()
        service = TryoutService(client)  # type: ignore[arg-type]
        reply = (
            '[{"question":"Q","options":["a","b"],"answer":0,"explanation":"e"}]'
        )
        await service.generate(
            USER, "twk", 1, FakeLLM(reply), "m"  # type: ignore[arg-type]
        )
        try:
            await service.start(USER)
        except ValueError as exc:
            assert "Bank soal belum cukup" in str(exc)
            return
        raise AssertionError("expected ValueError")

    asyncio.run(run())


def test_start_snapshots_full_skd_and_hides_answers() -> None:
    async def run() -> None:
        client = FakeClient()
        service = TryoutService(client)  # type: ignore[arg-type]
        _seed_bank(client)

        attempt = await service.start(USER)
        assert attempt.total_questions == sum(TRYOUT_COMPOSITION.values()) == 110
        assert attempt.status == "active"
        assert attempt.seconds_left > 90 * 60  # ~100 minutes
        # Public questions must not leak the answer key.
        assert all(not hasattr(q, "answer") for q in attempt.questions)
        sections = [q.section for q in attempt.questions]
        assert sections.count("twk") == 30
        assert sections.count("tiu") == 35
        assert sections.count("tkp") == 45

    asyncio.run(run())


def test_submit_grades_each_section_and_passes() -> None:
    async def run() -> None:
        client = FakeClient()
        service = TryoutService(client)  # type: ignore[arg-type]
        _seed_bank(client)
        attempt = await service.start(USER)

        snapshot = client.table("tryout_attempts").rows[0]["questions"]
        answers = [int(q["answer"]) for q in snapshot]
        graded = await service.submit(USER, attempt.id, answers)

        assert graded.status == "submitted"
        assert graded.result is not None
        assert graded.result.total_score == 110 * 5
        assert graded.result.total_max == 110 * 5
        assert graded.result.passed is True
        by_section = {s.section: s for s in graded.result.sections}
        assert by_section["twk"].score == 30 * 5
        assert by_section["tiu"].score == 35 * 5
        assert by_section["tkp"].score == 45 * 5
        assert by_section["tkp"].passing == TRYOUT_PASSING["tkp"]
        assert all(s.passed for s in graded.result.sections)

    asyncio.run(run())


def test_submit_all_wrong_fails() -> None:
    async def run() -> None:
        client = FakeClient()
        service = TryoutService(client)  # type: ignore[arg-type]
        _seed_bank(client)
        attempt = await service.start(USER)

        graded = await service.submit(USER, attempt.id, [-1] * attempt.total_questions)
        assert graded.result is not None
        assert graded.result.total_score == 0
        assert graded.result.passed is False
        assert all(not s.passed for s in graded.result.sections)

    asyncio.run(run())


def test_submit_missing_attempt_raises() -> None:
    async def run() -> None:
        service = TryoutService(FakeClient())  # type: ignore[arg-type]
        try:
            await service.submit(
                USER, "00000000-0000-0000-0000-0000000000ff", []
            )
        except KeyError:
            return
        raise AssertionError("expected KeyError")

    asyncio.run(run())