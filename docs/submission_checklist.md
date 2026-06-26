# EduFlow AssessmentOps Submission Checklist

Use this checklist before submitting to Devpost.

## Repository Readiness

- [ ] GitHub repository is public.
- [ ] Repository has MIT `LICENSE`.
- [ ] `README.md` explains the project clearly.
- [ ] `ARCHITECTURE.md` explains system architecture.
- [ ] `CODING_AGENT_LOG.md` includes Codex contribution evidence.
- [ ] `.gitignore` excludes secrets and local environment files.
- [ ] `backend/.env.example` exists with placeholder API key only.
- [ ] No real API key is committed.
- [ ] `samples/sample_input.md` exists.
- [ ] `samples/sample_output.json` exists and is valid JSON.

## Web Dashboard

- [ ] Intake screen works.
- [ ] Lesson notes validation requires at least 100 characters.
- [ ] Subject dropdown works.
- [ ] Difficulty dropdown works.
- [ ] Generate Quiz button starts the flow.
- [ ] Pipeline status screen shows all BPMN stages.
- [ ] Pipeline stages update through pending, processing, passed, failed, or waiting-for-human.
- [ ] Quiz review screen shows question cards.
- [ ] Each question card shows four options.
- [ ] Each card shows correct answer, difficulty, topic, and explanation.
- [ ] Approve All works.
- [ ] Reject Question works.
- [ ] Edit Question works.
- [ ] Export screen shows summary stats.
- [ ] Download JSON works.
- [ ] Download Markdown works.
- [ ] Copy to clipboard works.
- [ ] History screen shows generated packs during the session.
- [ ] Dashboard is responsive on mobile and desktop.

## Backend API

- [ ] `backend/server.py` runs.
- [ ] `GET /api/health` returns status.
- [ ] `POST /api/parse-topics` works.
- [ ] `POST /api/generate-quiz` works.
- [ ] `POST /api/validate-quiz` works.
- [ ] `POST /api/rewrite-quiz` works.
- [ ] `POST /api/export` works.
- [ ] CORS is enabled.
- [ ] Missing API key returns a clear message or local fallback.
- [ ] OpenAI quota/rate-limit errors are handled.
- [ ] API key is read from environment variable.

## UiPath Maestro BPMN

- [ ] Maestro process is created in UiPath Automation Cloud.
- [ ] Process variables are configured.
- [ ] Start Event is added.
- [ ] Intake task is added.
- [ ] Topic Parser Agent task is added.
- [ ] Topic clarity gateway is added.
- [ ] Topic clarification User Task is added.
- [ ] Quiz Generator Agent task is added.
- [ ] Quality Validator coded task is added.
- [ ] Quality threshold gateway is added.
- [ ] Rewrite Agent task is added.
- [ ] Rewrite retry limit is modeled.
- [ ] Human Review & Approval User Task is added.
- [ ] Reviewer decision gateway is added.
- [ ] Export & Delivery task is added.
- [ ] End Event is added.

## UiPath Agent Builder

- [ ] Topic Parser Agent created.
- [ ] Quiz Generator Agent created.
- [ ] Rewrite Agent created.
- [ ] Prompt files copied into agent instructions.
- [ ] Input fields mapped.
- [ ] Output fields mapped.
- [ ] Each agent tested with sample input.

## UiPath API Workflows

- [ ] OpenAI Topic Parser API Workflow created.
- [ ] OpenAI Quiz Generator API Workflow created.
- [ ] OpenAI Rewrite Agent API Workflow created.
- [ ] Backend Validator API Workflow created or coded validator implemented.
- [ ] Export API Workflow created.
- [ ] OpenAI API key stored in UiPath secret/asset.
- [ ] No API key appears in process notes or GitHub.

## Demo Video

- [ ] Demo is under the Devpost time limit.
- [ ] Shows the problem clearly.
- [ ] Shows dashboard intake.
- [ ] Shows BPMN pipeline tracker.
- [ ] Shows generated quiz cards.
- [ ] Shows quality score and validator feedback.
- [ ] Shows human review approval.
- [ ] Shows JSON/Markdown export.
- [ ] Explains UiPath Maestro BPMN orchestration.
- [ ] Mentions Agent Builder, API Workflows, User Tasks, gateways, and coded validation.
- [ ] Shows or references coding-agent evidence.

## Devpost Submission

- [ ] Project title is `EduFlow AssessmentOps`.
- [ ] Description uses `docs/devpost_description.md`.
- [ ] GitHub link is added.
- [ ] Demo video link is added.
- [ ] Screenshots are added.
- [ ] UiPath components are clearly listed.
- [ ] External tools are clearly listed.
- [ ] Coding-agent usage note is included.
- [ ] Submission completed before June 30, 2026 at 9:45 AM GMT+6.

## Final Manual Action in UiPath

Before submitting, open UiPath Automation Cloud and confirm the Maestro BPMN flow exists. The repository documentation is strong, but the Track 2 submission should visibly show that the business process is modeled in UiPath Maestro.
