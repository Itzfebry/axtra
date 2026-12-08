"""Tests for the Belajar (study) service: CRUD + material generation."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

from app.schemas import StudyReviewRequest, StudyTopicCreate, StudyTopicUpdate
from app.services.study_service import (
    StudyService,
    _parse_json_array,
    build_prompt,
)
from tests.fake_supabase import FakeClient


class FakeLLM:
    def __init__(self, reply: str = "## Ringkasan materi\nIsi materi.") -> None:
        self.reply = reply
        self.requests: list = []

    async def complete(self, request):  # noqa: ANN001 - mirrors LLMProvider
        self.requests.append(request)
        return self.reply, None


USER = "00000000-0000-0000-0000-000000000001"


def test_create_list_update_delete() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]

        created = await service.create(
            USER, StudyTopicCreate(title="CPNS TWK", subject="CPNS", goal="Lulus")
        )
        assert created.title == "CPNS TWK"
        assert created.progress == 0

        rows = await service.list_topics(USER)
        assert len(rows) == 1

        updated = await service.update(
            USER, created.id, StudyTopicUpdate(status="done")
        )
        assert updated.status == "done"
        assert updated.progress == 100

        await service.delete(USER, created.id)
        assert await service.list_topics(USER) == []

    asyncio.run(run())


def test_generate_material_saves_and_uses_prompt() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(
            USER, StudyTopicCreate(title="Deret angka", subject="CPNS", goal="Latihan")
        )

        llm = FakeLLM("## Ringkasan materi\nDeret aritmetika.")
        result = await service.generate_material(
            USER, topic.id, llm, "test-model", focus="fokus deret"  # type: ignore[arg-type]
        )

        assert "Deret aritmetika" in result.material
        # Prompt carries the topic identity and the extra focus.
        sent = llm.requests[0].messages[-1].content
        assert "Deret angka" in sent
        assert "fokus deret" in sent

    asyncio.run(run())


def test_create_uses_seksi_and_mirrors_subject() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(
            USER, StudyTopicCreate(title="Pancasila", seksi="TWK", exam="CPNS")
        )
        assert topic.seksi == "TWK"
        assert topic.exam == "CPNS"
        # Legacy field mirrors the structured section when subject is omitted.
        assert topic.subject == "TWK"

        updated = await service.update(USER, topic.id, StudyTopicUpdate(seksi="TIU"))
        assert updated.seksi == "TIU"

    asyncio.run(run())


def test_generate_missing_topic_raises() -> None:
    async def run() -> None:
        service = StudyService(FakeClient())  # type: ignore[arg-type]
        try:
            await service.generate_material(
                USER, "00000000-0000-0000-0000-0000000000ff", FakeLLM(), "m"  # type: ignore[arg-type]
            )
        except KeyError:
            return
        raise AssertionError("expected KeyError")

    asyncio.run(run())


def test_build_prompt_includes_fields() -> None:
    from app.schemas import StudyTopicOut

    topic = StudyTopicOut(
        id="1", title="Pancasila", subject="TWK", goal="Hafal sila", notes="catatan"
    )
    text = build_prompt(topic)
    assert "Pancasila" in text
    assert "Hafal sila" in text


def test_parse_json_array_repairs_latex_escapes() -> None:
    # Models emit `\(` (invalid JSON escape) when told to use LaTeX delimiters.
    raw = (
        r'[{"question":"Q","options":["\(a\)","\(b\)"],"answer":0,'
        r'"explanation":"\(a\) benar"}]'
    )
    parsed = _parse_json_array(raw)
    assert parsed is not None and len(parsed) == 1
    assert parsed[0]["options"][0] == r"\(a\)"
    # Valid double-backslash commands must be preserved.
    assert _parse_json_array(
        r'[{"q":"a","options":["\\times","b"],"answer":0,"explanation":"x"}]'
    )[0]["options"][0] == "\\times"


def test_parse_json_array_salvages_truncated_reply() -> None:
    raw = (
        '[{"question":"Q1","options":["a","b"],"answer":0,"explanation":"e"},'
        '{"question":"Q2","options":["a","b"],"answer":0,"expl"'
    )
    parsed = _parse_json_array(raw)
    assert parsed is not None and [item["question"] for item in parsed] == ["Q1"]


def test_generate_quiz_parses_and_grades() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="TWK"))

        reply = (
            '[{"question":"Sila pertama?","options":["Ketuhanan","Kemanusiaan"],'
            '"answer":0,"explanation":"Sila 1."}]'
        )
        quizzed = await service.generate_quiz(
            USER, topic.id, FakeLLM(reply), "m"  # type: ignore[arg-type]
        )
        assert len(quizzed.quiz) == 1
        question = quizzed.quiz[0]
        assert len(question.options) == 2

        # Answer with the (shuffled) correct index, then a wrong one.
        graded = await service.grade_quiz(USER, topic.id, [question.answer])
        assert graded.correct == 1
        assert graded.score == 100
        assert graded.results[0].correct is True

        wrong_pick = (question.answer + 1) % len(question.options)
        wrong = await service.grade_quiz(USER, topic.id, [wrong_pick])
        assert wrong.correct == 0

        refreshed = await service.get(USER, topic.id)
        assert refreshed is not None
        assert [attempt.score for attempt in refreshed.quiz_history] == [100, 0]

    asyncio.run(run())


def test_quiz_history_config_and_delete() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="TWK"))
        reply = (
            '[{"question":"Q","options":["a","b"],"answer":0,"explanation":"e"}]'
        )
        quizzed = await service.generate_quiz(
            USER,
            topic.id,
            FakeLLM(reply),
            "m",  # type: ignore[arg-type]
            count=10,
            level="sulit",
        )
        assert quizzed.quiz_count == 10
        assert quizzed.quiz_level == "sulit"

        await service.grade_quiz(USER, topic.id, [0])
        refreshed = await service.get(USER, topic.id)
        assert refreshed is not None
        attempt = refreshed.quiz_history[-1]
        assert attempt.count == 10
        assert attempt.level == "sulit"

        after = await service.delete_history(USER, topic.id, 0)
        assert after.quiz_history == []
        try:
            await service.delete_history(USER, topic.id, 0)
        except IndexError:
            pass
        else:  # pragma: no cover - guard against silent no-op
            raise AssertionError("expected IndexError")

    asyncio.run(run())


def test_quiz_options_shuffled_but_answer_stays_correct() -> None:
    from app.services.study_service import _shuffle_options

    seen: set[int] = set()
    for _ in range(200):
        options = ["A", "B", "C", "D"]
        shuffled, answer = _shuffle_options(options, 2)
        assert shuffled[answer] == "C"
        seen.add(answer)
    # The correct index must spread across all positions, not stay at A/B.
    assert seen == {0, 1, 2, 3}


def test_quiz_distribution_and_level_setting() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="TWK"))

        reply = (
            '[{"question":"Q","options":["a","b"],"answer":0,"explanation":"e"}]'
        )
        mixed = FakeLLM(reply)
        await service.generate_quiz(
            USER, topic.id, mixed, "m", count=10  # type: ignore[arg-type]
        )
        prompt = mixed.requests[0].messages[-1].content
        assert "JUMLAH SOAL: 10" in prompt
        # Default mix: 30% mudah, 50% sedang, 20% sulit.
        assert "3 soal mudah" in prompt
        assert "5 soal sedang" in prompt
        assert "2 soal sulit" in prompt

        fixed = FakeLLM(reply)
        await service.generate_quiz(
            USER, topic.id, fixed, "m", count=5, level="sulit"  # type: ignore[arg-type]
        )
        fixed_prompt = fixed.requests[0].messages[-1].content
        assert "semuanya tingkat sulit" in fixed_prompt
        assert "soal mudah" not in fixed_prompt

    asyncio.run(run())


def test_explain_question_caches_result() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="TWK"))
        reply = (
            '[{"question":"Q","options":["a","b"],"answer":0,"explanation":"e"}]'
        )
        await service.generate_quiz(
            USER, topic.id, FakeLLM(reply), "m"  # type: ignore[arg-type]
        )

        first = FakeLLM("Penjelasan detail.")
        text = await service.explain_question(
            USER, topic.id, first, "m", 0  # type: ignore[arg-type]
        )
        assert text == "Penjelasan detail."
        assert first.requests

        # Cached: a second click must not call the model again.
        second = FakeLLM("lain")
        assert (
            await service.explain_question(
                USER, topic.id, second, "m", 0  # type: ignore[arg-type]
            )
            == "Penjelasan detail."
        )
        assert not second.requests

        refreshed = await service.get(USER, topic.id)
        assert refreshed is not None
        assert refreshed.quiz[0].detail == "Penjelasan detail."

    asyncio.run(run())


def test_import_source_feeds_prompt() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="Deret"))

        imported = await service.import_source(
            USER, topic.id, "modul.txt", "Deret aritmetika naik konstan."
        )
        assert imported.source_filename == "modul.txt"
        assert imported.source_chars > 0

        llm = FakeLLM("materi")
        await service.generate_material(USER, topic.id, llm, "m")  # type: ignore[arg-type]
        assert "Deret aritmetika" in llm.requests[0].messages[-1].content

    asyncio.run(run())


def test_schedule_review_and_link_goal() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="CPNS"))

        reviewed = await service.schedule_review(
            USER, topic.id, StudyReviewRequest(days=3)
        )
        assert reviewed.next_review_at is not None
        assert client.table("schedules").rows

        linked = await service.link_goal(USER, topic.id)
        assert linked.goal_id is not None
        assert client.table("goals").rows

    asyncio.run(run())


def test_schedule_review_dedupes() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="CPNS"))

        await service.schedule_review(USER, topic.id, StudyReviewRequest(days=1))
        await service.schedule_review(USER, topic.id, StudyReviewRequest(days=7))

        schedules = client.table("schedules").rows
        assert len(schedules) == 2
        active = [row for row in schedules if row.get("status") == "active"]
        assert len(active) == 1

    asyncio.run(run())


def test_grade_keeps_wrong_bank_and_autoschedules_review() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="TWK"))
        reply = (
            '[{"question":"Q1","options":["a","b"],"answer":0,"explanation":"e1"},'
            '{"question":"Q2","options":["a","b"],"answer":1,"explanation":"e2"}]'
        )
        await service.generate_quiz(
            USER, topic.id, FakeLLM(reply), "m"  # type: ignore[arg-type]
        )
        quizzed = await service.get(USER, topic.id)
        assert quizzed is not None
        q1, q2 = quizzed.quiz[0], quizzed.quiz[1]

        # Q1 right, Q2 wrong → the bank keeps only the missed question.
        wrong_pick = (q2.answer + 1) % len(q2.options)
        graded = await service.grade_quiz(USER, topic.id, [q1.answer, wrong_pick])
        assert graded.correct == 1
        refreshed = await service.get(USER, topic.id)
        assert refreshed is not None
        assert [w.index for w in refreshed.wrong_questions] == [1]
        assert refreshed.wrong_questions[0].answer == q2.answer
        assert refreshed.next_review_at is not None
        active = [
            row
            for row in client.table("schedules").rows
            if row.get("status") == "active"
        ]
        assert len(active) == 1
        now = datetime.now(timezone.utc)
        # Half-correct (score 50) → review in ~2 days (SM-2 lite).
        assert now + timedelta(days=1) <= refreshed.next_review_at < now + timedelta(
            days=3
        )

        # A perfect retry clears the bank and pushes the review further out.
        before = refreshed.next_review_at
        await service.grade_quiz(USER, topic.id, [q1.answer, q2.answer])
        after = await service.get(USER, topic.id)
        assert after is not None
        assert after.wrong_questions == []
        assert after.next_review_at is not None
        assert after.next_review_at > before

        # Nothing is due yet (the review is scheduled in the future).
        assert await service.list_due(USER) == []

    asyncio.run(run())


def test_list_due_only_returns_past_active_reviews() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
        client.seed(
            "study_topics",
            [
                {"id": "t1", "user_id": USER, "title": "Past", "status": "active",
                 "next_review_at": past},
                {"id": "t2", "user_id": USER, "title": "Future", "status": "active",
                 "next_review_at": future},
                {"id": "t3", "user_id": USER, "title": "Done", "status": "done",
                 "next_review_at": past},
                {"id": "t4", "user_id": USER, "title": "None", "status": "active",
                 "next_review_at": None},
            ],
        )
        due = await service.list_due(USER)
        assert [topic.id for topic in due] == ["t1"]

    asyncio.run(run())


def test_delete_archives_goal_and_cancels_reviews() -> None:
    async def run() -> None:
        client = FakeClient()
        service = StudyService(client)  # type: ignore[arg-type]
        topic = await service.create(USER, StudyTopicCreate(title="CPNS"))

        linked = await service.link_goal(USER, topic.id)
        assert linked.goal_id is not None
        await service.schedule_review(USER, topic.id, StudyReviewRequest(days=3))

        await service.delete(USER, topic.id)

        assert await service.list_topics(USER) == []
        goals = client.table("goals").rows
        assert goals and all(row.get("status") == "archived" for row in goals)
        schedules = client.table("schedules").rows
        assert schedules and all(
            row.get("status") == "cancelled" for row in schedules
        )

    asyncio.run(run())
