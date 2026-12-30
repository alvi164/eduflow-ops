"""Pure validation and normalization helpers for EduFlow AssessmentOps.

Extracted from ``server.py`` (first step of the monolith split documented in
``docs/REFACTOR_PLAN.md``). These functions have no Flask or network
dependencies, so they can be unit-tested in isolation. ``server.py``
re-exports them, preserving the previous import surface.
"""

from __future__ import annotations

import re
from collections import Counter
from typing import Any

QUALITY_THRESHOLD = 70


def clean_text(value: Any) -> str:
    return str(value or "").strip()


def clamp_int(value: Any, minimum: int, maximum: int) -> int:
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        parsed = minimum
    return max(minimum, min(maximum, parsed))


def validate_questions(questions: list[dict[str, Any]]) -> dict[str, Any]:
    score = 100
    feedback: list[str] = []
    topic_counter: Counter[str] = Counter()
    difficulty_counter: Counter[str] = Counter()
    seen_questions: set[str] = set()

    for index, question in enumerate(questions, start=1):
        text = clean_text(question.get("question", ""))
        options = question.get("options", [])
        answer = clean_text(question.get("answer", ""))
        explanation = clean_text(question.get("explanation", ""))
        difficulty = clean_text(question.get("difficulty", "medium")).lower()
        topic = clean_text(question.get("topic", "general"))

        topic_counter[topic] += 1
        difficulty_counter[difficulty] += 1

        if len(text) < 12:
            score -= 8
            feedback.append(f"Question {index} is too short or unclear.")

        normalized_text = re.sub(r"\W+", "", text.lower())
        if normalized_text in seen_questions:
            score -= 10
            feedback.append(f"Question {index} appears to duplicate another question.")
        seen_questions.add(normalized_text)

        if not isinstance(options, list) or len(options) != 4:
            score -= 10
            feedback.append(f"Question {index} must have exactly four options.")
        elif answer and answer not in options:
            score -= 8
            feedback.append(f"Question {index} answer must match one of the options.")

        if difficulty not in {"easy", "medium", "hard"}:
            score -= 5
            feedback.append(f"Question {index} has an invalid difficulty tag.")

        if len(explanation) < 20:
            score -= 6
            feedback.append(f"Question {index} needs a clearer explanation.")

        if not topic:
            score -= 4
            feedback.append(f"Question {index} is missing a topic tag.")

    if len(topic_counter) < 2 and len(questions) >= 5:
        score -= 8
        feedback.append("Topic coverage is narrow; include more than one topic.")

    if len(questions) >= 6:
        hard_count = difficulty_counter["hard"]
        easy_count = difficulty_counter["easy"]
        medium_count = difficulty_counter["medium"]
        if hard_count == 0 or easy_count == 0 or medium_count == 0:
            score -= 8
            feedback.append("Difficulty distribution should include easy, medium, and hard questions.")

    score = max(0, min(100, score))
    if not feedback:
        feedback.append("Quiz passes coded validation checks.")

    return {
        "passed": score >= QUALITY_THRESHOLD,
        "score": score,
        "feedback": feedback,
        "difficulty_breakdown": dict(difficulty_counter),
        "topic_coverage_count": len(topic_counter),
    }


def normalize_topic_response(payload: dict[str, Any]) -> dict[str, Any]:
    topics = payload.get("topics", [])
    objectives = payload.get("objectives", [])
    return {
        "topics": topics if isinstance(topics, list) else [],
        "objectives": objectives if isinstance(objectives, list) else [],
        "confidence": clamp_int(payload.get("confidence", 70), 0, 100),
        "clarification_needed": bool(payload.get("clarification_needed", False)),
        "clarification_question": clean_text(payload.get("clarification_question", "")),
    }


def normalize_questions(questions: list[Any], topics: list[Any] | None = None) -> list[dict[str, Any]]:
    topic_values = [str(topic) for topic in (topics or [])] or ["General"]
    normalized = []
    for index, raw in enumerate(questions, start=1):
        if not isinstance(raw, dict):
            continue
        options = raw.get("options", [])
        if not isinstance(options, list):
            options = []
        normalized.append(
            {
                "id": clean_text(raw.get("id", f"q{index}")),
                "question": clean_text(raw.get("question", "")),
                "options": [clean_text(option) for option in options][:4],
                "answer": clean_text(raw.get("answer", "")),
                "difficulty": clean_text(raw.get("difficulty", "medium")).lower(),
                "topic": clean_text(raw.get("topic", topic_values[(index - 1) % len(topic_values)])),
                "explanation": clean_text(raw.get("explanation", "")),
            }
        )
    return normalized


def summarize_questions(questions: list[dict[str, Any]]) -> dict[str, Any]:
    difficulty = Counter(clean_text(item.get("difficulty", "medium")).lower() for item in questions)
    topics = Counter(clean_text(item.get("topic", "General")) for item in questions)
    return {
        "total_questions": len(questions),
        "difficulty_breakdown": dict(difficulty),
        "topic_coverage_percentage": 100 if topics else 0,
        "topics": list(topics.keys()),
    }
