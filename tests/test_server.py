import os
import unittest
from unittest import mock

from backend.server import app
from backend.validation import clamp_int, clean_text, validate_questions


class BackendSmokeTests(unittest.TestCase):
    def setUp(self):
        app.config.update(TESTING=True)
        self.client = app.test_client()

    @mock.patch.dict(os.environ, {"OPENAI_API_KEY": ""})
    def test_health_endpoint(self):
        response = self.client.get("/api/health")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["ok"])

    @mock.patch.dict(os.environ, {"OPENAI_API_KEY": ""})
    def test_local_fallback_generates_and_exports_quiz(self):
        lesson = (
            "Newton's laws describe how force changes motion. The first law covers "
            "inertia, the second law connects force, mass, and acceleration, and "
            "the third law explains equal and opposite action-reaction forces."
        )

        topics_response = self.client.post(
            "/api/parse-topics",
            json={"content": lesson, "subject": "Physics"},
        )
        self.assertEqual(topics_response.status_code, 200)
        topics_payload = topics_response.get_json()
        self.assertGreaterEqual(len(topics_payload["topics"]), 1)

        quiz_response = self.client.post(
            "/api/generate-quiz",
            json={
                "subject": "Physics",
                "topics": topics_payload["topics"],
                "objectives": topics_payload["objectives"],
                "difficulty": "mixed",
                "count": 6,
            },
        )
        self.assertEqual(quiz_response.status_code, 200)
        quiz_payload = quiz_response.get_json()
        self.assertEqual(len(quiz_payload["questions"]), 6)

        export_response = self.client.post(
            "/api/export",
            json={
                "questions": quiz_payload["questions"],
                "metadata": {"subject": "Physics", "difficulty": "mixed"},
            },
        )
        self.assertEqual(export_response.status_code, 200)
        export_payload = export_response.get_json()
        self.assertIn("EduFlow Quiz Pack", export_payload["markdown"])

    @mock.patch.dict(os.environ, {"OPENAI_API_KEY": ""})
    def test_rewrite_repairs_malformed_question(self):
        response = self.client.post(
            "/api/rewrite-quiz",
            json={
                "questions": [
                    {
                        "id": "q1",
                        "question": "Bad?",
                        "options": ["A", "B"],
                        "answer": "Missing",
                        "difficulty": "unknown",
                        "topic": "",
                        "explanation": "",
                    }
                ],
                "feedback": ["Fix malformed question."],
                "topics": ["Force"],
            },
        )

        self.assertEqual(response.status_code, 200)
        question = response.get_json()["questions"][0]
        self.assertEqual(len(question["options"]), 4)
        self.assertIn(question["answer"], question["options"])
        self.assertEqual(question["difficulty"], "medium")
        self.assertGreaterEqual(len(question["explanation"]), 20)


class ValidationErrorTests(unittest.TestCase):
    """Bad input must fail fast with 400 + an error message, never a 500."""

    def setUp(self):
        app.config.update(TESTING=True)
        self.client = app.test_client()

    def assert_bad_request(self, path, payload):
        response = self.client.post(path, json=payload)
        self.assertEqual(response.status_code, 400, path)
        self.assertIn("error", response.get_json())

    def test_health_shape(self):
        with mock.patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            payload = self.client.get("/api/health").get_json()
        self.assertTrue(payload["ok"])
        self.assertFalse(payload["openai_configured"])
        self.assertIn("model", payload)
        self.assertIn("service", payload)

    def test_parse_topics_rejects_short_content(self):
        self.assert_bad_request("/api/parse-topics", {"content": "too short"})

    def test_generate_quiz_requires_topics(self):
        self.assert_bad_request("/api/generate-quiz", {"topics": []})
        self.assert_bad_request("/api/generate-quiz", {})

    def test_validate_rewrite_export_require_questions(self):
        for path in ("/api/validate-quiz", "/api/rewrite-quiz", "/api/export"):
            self.assert_bad_request(path, {"questions": []})
            self.assert_bad_request(path, {})

    def test_non_json_body_is_treated_as_empty_payload(self):
        response = self.client.post(
            "/api/validate-quiz", data="not json", content_type="text/plain"
        )
        self.assertEqual(response.status_code, 400)

    def test_validate_quiz_scores_malformed_question(self):
        response = self.client.post(
            "/api/validate-quiz",
            json={"questions": [{"question": "Bad?", "options": ["A"],
                                 "answer": "Missing", "difficulty": "unknown",
                                 "topic": "", "explanation": ""}]},
        )
        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertFalse(payload["passed"])
        self.assertLess(payload["score"], 100)
        self.assertTrue(payload["feedback"])


class ValidationHelperTests(unittest.TestCase):
    def test_clean_text_and_clamp_int(self):
        self.assertEqual(clean_text("  hi "), "hi")
        self.assertEqual(clean_text(None), "")
        self.assertEqual(clamp_int("7", 1, 25), 7)
        self.assertEqual(clamp_int(999, 1, 25), 25)
        self.assertEqual(clamp_int("nope", 1, 25), 1)

    def test_validate_questions_accepts_well_formed_set(self):
        questions = [
            {
                "question": f"Which statement best explains concept {i}?",
                "options": ["Correct", "Wrong A", "Wrong B", "Wrong C"],
                "answer": "Correct",
                "difficulty": level,
                "topic": f"Topic {i}",
                "explanation": "A sufficiently detailed explanation.",
            }
            for i, level in enumerate(
                ["easy", "medium", "hard", "easy", "medium", "hard"], start=1
            )
        ]
        result = validate_questions(questions)
        self.assertTrue(result["passed"])
        self.assertEqual(result["score"], 100)
        self.assertEqual(result["topic_coverage_count"], 6)


if __name__ == "__main__":
    unittest.main()
