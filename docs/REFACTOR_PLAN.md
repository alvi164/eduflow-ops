# Backend Refactor Plan

`backend/server.py` started as a ~19 KB monolith mixing routes, OpenAI calls,
fallbacks, validation, and export formatting.

## Done in this change (low risk, behavior-preserving)

- Extracted pure validation/normalization helpers into
  `backend/validation.py`: `clean_text`, `clamp_int`, `validate_questions`,
  `normalize_topic_response`, `normalize_questions`, `summarize_questions`,
  and `QUALITY_THRESHOLD`. No Flask or network dependencies.
- `server.py` re-exports those names, so existing imports
  (`from backend.server import validate_questions`) keep working, and both
  entry points work: `python backend/server.py` and
  `python -m backend.server` / test imports of `backend.server`.
- Route paths, request/response shapes, and status codes are unchanged.

## Next steps (separate PRs, each with tests first)

1. `backend/openai_client.py` — `call_openai_json` + `extract_output_text`,
   with mocked-`requests` tests for 429 / non-JSON / error payloads.
2. `backend/fallbacks.py` — `fallback_topics`, `fallback_quiz`,
   `local_rewrite` (deterministic demo generators).
3. `backend/exporters.py` — `to_markdown` and export payload assembly.
4. `backend/config.py` — environment parsing (`HOST`, `PORT`, model, CORS)
   so tests can build the app with explicit config; then an app factory
   (`create_app`) instead of module-level `app`.
5. Frontend: add lightweight checks for `web/app.js` (e.g. `node --check`
   in CI) before considering a framework or bundler.

Each step should keep the previous module's names re-exported for one release
so external imports do not break silently.
