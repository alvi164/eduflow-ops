# Contributing

Thanks for your interest in EduFlow AssessmentOps.

## Quick start

```bash
docker compose up --build   # dashboard :8080, API :5000 (no API key needed)
```

Or run the backend directly:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # optional; empty key = local fallback demo mode
python server.py
```

## Tests

From the repository root:

```bash
python -m unittest discover -s tests -v
python -m py_compile backend/server.py backend/validation.py
python -m json.tool samples/sample_output.json > /dev/null
```

Please add or update tests for any endpoint or validation change. Tests must
not require a real OpenAI key or network access — use the local fallback mode
(empty `OPENAI_API_KEY`) or mocks.

## Guidelines

- Keep changes small and focused; one concern per pull request.
- Never commit `.env`, API keys, or UiPath credentials (see `SECURITY.md`).
- Keep API keys server-side only; never put them in `web/` JavaScript.
- Preserve existing API contracts (`/api/health`, `/api/parse-topics`,
  `/api/generate-quiz`, `/api/validate-quiz`, `/api/rewrite-quiz`,
  `/api/export`) or call out breaking changes explicitly in the PR.
- Pure logic belongs in `backend/validation.py`-style modules with unit
  tests; route handlers in `backend/server.py` should stay thin
  (see `docs/REFACTOR_PLAN.md`).
- Dependency bumps: stay within the compatible ranges in
  `backend/requirements.txt`; major upgrades need their own PR with test notes.

## Pull requests

Describe what changed, why, and how you tested it. Screenshots are welcome
for dashboard changes.
