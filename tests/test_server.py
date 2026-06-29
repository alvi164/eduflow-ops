import os
import unittest
from unittest import mock

from backend.server import app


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


if __name__ == "__main__":
    unittest.main()
