"""
EduFlow AssessmentOps backend API.

This Flask server is the local prototype companion for the UiPath Maestro BPMN
workflow. In the final UiPath implementation, the same contracts can be wired
through UiPath API Workflows and Agent Builder agents.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS

try:  # Imported as ``backend.server`` (tests, ``python -m backend.server``).
    from backend.validation import (  # noqa: F401  (re-exported for compatibility)
        QUALITY_THRESHOLD,
        clamp_int,
        clean_text,
        normalize_questions,
        normalize_topic_response,
        summarize_questions,
        validate_questions,
    )
except ImportError:  # Run as a script: ``python backend/server.py``.
    from validation import (  # type: ignore[no-redef]  # noqa: F401
        QUALITY_THRESHOLD,
        clamp_int,
        clean_text,
        normalize_questions,
        normalize_topic_response,
        summarize_questions,
        validate_questions,
    )


BASE_DIR = Path(__file__).resolve().parent
REPO_DIR = BASE_DIR.parent
PROMPTS_DIR = REPO_DIR / "prompts"

BACKEND_ENV_FILE = BASE_DIR / ".env"
BACKEND_ENV_EXISTS = BACKEND_ENV_FILE.exists()
load_dotenv(BACKEND_ENV_FILE)
BACKEND_PORT = int(os.getenv("PORT", "5000"))
BACKEND_HOST = os.getenv("HOST", "127.0.0.1")
DEFAULT_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o")
load_dotenv(REPO_DIR / ".env", override=False)
ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://127.0.0.1:8080,http://localhost:8080",
    ).split(",")
    if origin.strip()
]
BACKEND_DEBUG = os.getenv("FLASK_DEBUG", "0") == "1"

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": ALLOWED_ORIGINS}})

OPENAI_API_URL = "https://api.openai.com/v1/responses"


@app.get("/api/health")
def health() -> tuple[Any, int]:
    return jsonify(
        {
            "ok": True,
            "openai_configured": bool(os.getenv("OPENAI_API_KEY")),
            "model": DEFAULT_MODEL,
            "service": "EduFlow AssessmentOps API",
        }
    ), 200


@app.post("/api/parse-topics")
def parse_topics() -> tuple[Any, int]:
    payload = get_json_payload()
    content = clean_text(payload.get("content", ""))
    subject = clean_text(payload.get("subject", "General"))

    if len(content) < 100:
        return error_response("Lesson content must be at least 100 characters.", 400)

    prompt = read_prompt(
        "topic_parser.md",
        fallback=(
            "You are an academic topic parser. Extract clear topics and learning "
            "objectives from lesson text. Return strict JSON with keys: topics, "
            "objectives, confidence, clarification_needed, clarification_question."
        ),
    )

    ai_payload, status = call_openai_json(
        system_prompt=prompt,
        user_payload={"content": content, "subject": subject},
        fallback=fallback_topics(content, subject),
    )
    if status != 200:
        return jsonify(ai_payload), status

    return jsonify(normalize_topic_response(ai_payload)), 200


@app.post("/api/generate-quiz")
def generate_quiz() -> tuple[Any, int]:
    payload = get_json_payload()
    topics = payload.get("topics", [])
    objectives = payload.get("objectives", [])
    difficulty = clean_text(payload.get("difficulty", "mixed"))
    count = clamp_int(payload.get("count", 10), minimum=1, maximum=25)
    subject = clean_text(payload.get("subject", "General"))

    if not isinstance(topics, list) or not topics:
        return error_response("At least one topic is required.", 400)

    prompt = read_prompt(
        "quiz_generator.md",
        fallback=(
            "You are an assessment item writer. Generate multiple-choice quiz "
            "questions with exactly four options, one correct answer, an "
            "explanation, a difficulty tag, and a topic tag. Return strict JSON."
        ),
    )

    fallback = fallback_quiz(topics, objectives, difficulty, count, subject)
    ai_payload, status = call_openai_json(
        system_prompt=prompt,
        user_payload={
            "topics": topics,
            "objectives": objectives,
            "difficulty": difficulty,
            "count": count,
            "subject": subject,
        },
        fallback=fallback,
    )
    if status != 200:
        return jsonify(ai_payload), status

    questions = normalize_questions(ai_payload.get("questions", []), topics)
    validation = validate_questions(questions)

    return jsonify(
        {
            "questions": questions,
            "quality_score": validation["score"],
            "validator_feedback": validation["feedback"],
        }
    ), 200


@app.post("/api/validate-quiz")
def validate_quiz() -> tuple[Any, int]:
    payload = get_json_payload()
    questions = payload.get("questions", [])

    if not isinstance(questions, list) or not questions:
        return error_response("questions must be a non-empty array.", 400)

    result = validate_questions(questions)
    return jsonify(result), 200


@app.post("/api/rewrite-quiz")
def rewrite_quiz() -> tuple[Any, int]:
    payload = get_json_payload()
    questions = payload.get("questions", [])
    feedback = payload.get("feedback", [])
    topics = payload.get("topics", [])

    if not isinstance(questions, list) or not questions:
        return error_response("questions must be a non-empty array.", 400)

    prompt = read_prompt(
        "rewrite_agent.md",
        fallback=(
            "You are a quiz rewrite agent. Improve weak questions using validator "
            "feedback. Keep the same JSON structure and return only JSON."
        ),
    )

    fallback = {"questions": local_rewrite(questions, feedback)}
    ai_payload, status = call_openai_json(
        system_prompt=prompt,
        user_payload={"questions": questions, "feedback": feedback, "topics": topics},
        fallback=fallback,
    )
    if status != 200:
        return jsonify(ai_payload), status

    rewritten = normalize_questions(ai_payload.get("questions", []), topics)
    return jsonify({"questions": rewritten}), 200


@app.post("/api/export")
def export_quiz() -> tuple[Any, int]:
    payload = get_json_payload()
    questions = payload.get("questions", [])
    metadata = payload.get("metadata", {})

    if not isinstance(questions, list) or not questions:
        return error_response("questions must be a non-empty array.", 400)

    export_payload = {
        "metadata": metadata,
        "questions": questions,
        "summary": summarize_questions(questions),
    }

    return jsonify(
        {
            "json": json.dumps(export_payload, indent=2, ensure_ascii=False),
            "markdown": to_markdown(export_payload),
        }
    ), 200


def call_openai_json(
    *,
    system_prompt: str,
    user_payload: dict[str, Any],
    fallback: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], int]:
    """Call OpenAI and parse strict JSON output.

    If no API key is configured, the backend returns a local deterministic
    fallback. This keeps demos usable while still making secret handling clear.
    """

    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        if fallback is not None:
            return {**fallback, "mode": "local_fallback"}, 200
        return {"error": "OPENAI_API_KEY is missing. Add it to backend/.env."}, 401

    body = {
        "model": DEFAULT_MODEL,
        "input": [
            {
                "role": "developer",
                "content": [{"type": "input_text", "text": system_prompt}],
            },
            {
                "role": "user",
                "content": [{"type": "input_text", "text": json.dumps(user_payload)}],
            },
        ],
        "text": {"format": {"type": "json_object"}},
    }

    try:
        response = requests.post(
            OPENAI_API_URL,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json=body,
            timeout=60,
        )
    except requests.RequestException as exc:
        return {"error": "OpenAI request failed.", "detail": str(exc)}, 502

    try:
        response_payload = response.json()
    except ValueError:
        return {"error": "OpenAI returned a non-JSON response."}, 502

    if response.status_code == 429:
        return {
            "error": "OpenAI quota or rate limit reached.",
            "detail": response_payload.get("error", {}).get("message", "Try again later."),
        }, 429

    if not response.ok:
        return {
            "error": "OpenAI API error.",
            "detail": response_payload.get("error", {}).get("message", "Unknown error."),
        }, response.status_code

    output_text = extract_output_text(response_payload)
    if not output_text:
        return {"error": "OpenAI response did not include text output."}, 502

    try:
        return json.loads(output_text), 200
    except json.JSONDecodeError:
        return {"error": "OpenAI returned invalid JSON.", "raw": output_text[:500]}, 502


def fallback_topics(content: str, subject: str) -> dict[str, Any]:
    words = [
        word.title()
        for word in re.findall(r"[A-Za-z][A-Za-z\-]{4,}", content)
        if word.lower() not in {"about", "their", "there", "which", "these", "those", "lesson"}
    ]
    topics = list(dict.fromkeys(words))[:5] or [subject, "Core Concept", "Application"]
    return {
        "topics": topics,
        "objectives": [f"Explain {topic} in context." for topic in topics[:3]],
        "confidence": 72,
        "clarification_needed": False,
        "clarification_question": "",
    }


def fallback_quiz(
    topics: list[Any],
    objectives: list[Any],
    difficulty: str,
    count: int,
    subject: str,
) -> dict[str, Any]:
    topic_values = [str(topic) for topic in topics] or [subject]
    difficulties = ["easy", "medium", "hard"]
    questions = []

    for index in range(count):
        topic = topic_values[index % len(topic_values)]
        level = difficulties[index % len(difficulties)] if difficulty == "mixed" else difficulty
        correct = f"{topic} is connected to the lesson objective."
        questions.append(
            {
                "id": f"q{index + 1}",
                "question": f"Which statement best explains {topic}?",
                "options": [
                    correct,
                    f"{topic} is unrelated to {subject}.",
                    f"{topic} should not be reviewed.",
                    f"{topic} only matters after export.",
                ],
                "answer": correct,
                "difficulty": level if level in {"easy", "medium", "hard"} else "medium",
                "topic": topic,
                "explanation": (
                    objectives[index % len(objectives)]
                    if objectives
                    else f"This question checks understanding of {topic}."
                ),
            }
        )

    return {"questions": questions, "quality_score": 75}


def local_rewrite(questions: list[dict[str, Any]], feedback: list[Any]) -> list[dict[str, Any]]:
    feedback_text = " ".join(str(item) for item in feedback)
    rewritten = []
    for index, question in enumerate(questions, start=1):
        item = dict(question)
        item["question"] = clean_text(item.get("question", ""))
        if len(item["question"]) < 12:
            item["question"] = f"Which statement best explains concept {index}?"

        item["explanation"] = clean_text(item.get("explanation", ""))
        if len(item["explanation"]) < 20:
            item["explanation"] = (
                "This revised explanation addresses validator feedback"
                f" and clarifies the correct answer. {feedback_text[:80]}"
            ).strip()

        if not isinstance(item.get("options"), list) or len(item["options"]) != 4:
            item["options"] = ["A valid answer", "Distractor 1", "Distractor 2", "Distractor 3"]
            item["answer"] = "A valid answer"

        item["options"] = [clean_text(option) for option in item["options"][:4]]
        item["answer"] = clean_text(item.get("answer", ""))
        if item["answer"] not in item["options"]:
            item["answer"] = item["options"][0]

        difficulty = clean_text(item.get("difficulty", "medium")).lower()
        item["difficulty"] = difficulty if difficulty in {"easy", "medium", "hard"} else "medium"
        item["topic"] = clean_text(item.get("topic", "")) or "General"
        rewritten.append(item)
    return rewritten


def to_markdown(export_payload: dict[str, Any]) -> str:
    metadata = export_payload.get("metadata", {})
    questions = export_payload.get("questions", [])
    summary = export_payload.get("summary", {})
    lines = [
        "# EduFlow Quiz Pack",
        "",
        f"Subject: {metadata.get('subject', 'General')}",
        f"Difficulty: {metadata.get('difficulty', 'mixed')}",
        f"Total Questions: {summary.get('total_questions', len(questions))}",
        "",
        "## Questions",
    ]

    for index, item in enumerate(questions, start=1):
        lines.extend(
            [
                "",
                f"### {index}. {item.get('question', '')}",
                "",
                f"Topic: {item.get('topic', 'General')}",
                f"Difficulty: {item.get('difficulty', 'medium')}",
                "",
            ]
        )
        for option in item.get("options", []):
            lines.append(f"- {option}")
        lines.extend(
            [
                "",
                f"Correct Answer: {item.get('answer', '')}",
                f"Explanation: {item.get('explanation', '')}",
            ]
        )

    return "\n".join(lines) + "\n"


def read_prompt(filename: str, fallback: str) -> str:
    path = PROMPTS_DIR / filename
    if path.exists():
        return path.read_text(encoding="utf-8")
    return fallback


def extract_output_text(payload: dict[str, Any]) -> str:
    if isinstance(payload.get("output_text"), str):
        return payload["output_text"]

    for output in payload.get("output", []):
        for content in output.get("content", []):
            text = content.get("text")
            if isinstance(text, str):
                return text

    return ""


def get_json_payload() -> dict[str, Any]:
    payload = request.get_json(silent=True)
    return payload if isinstance(payload, dict) else {}


def error_response(message: str, status_code: int) -> tuple[Any, int]:
    return jsonify({"error": message}), status_code


if __name__ == "__main__":
    app.run(host=BACKEND_HOST, port=BACKEND_PORT, debug=BACKEND_DEBUG)

