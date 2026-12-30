# EduFlow AssessmentOps

EduFlow AssessmentOps is a UiPath Maestro BPMN-powered educational content operations system for turning raw lesson notes into validated, reviewer-approved quiz packs. It is built for the UiPath AgentHack 2026, Track 2: UiPath Maestro BPMN.

Author: **Syad Mehedi Hasan Alvi**  
Institution: United International University, Dhaka, Bangladesh  
License: MIT

## Problem

Teachers, tutors, and academic content creators spend hours converting lesson materials into quizzes, balancing difficulty, checking question quality, and formatting output for learners. This work is repetitive, error-prone, and difficult to govern when multiple people are involved.

EduFlow AssessmentOps turns that manual process into a predictable, auditable business workflow. UiPath Maestro BPMN coordinates every stage, while OpenAI-powered agents and coded validation steps perform the specialized content operations.

## Solution

EduFlow AssessmentOps accepts raw lesson notes or chapter summaries and produces a structured quiz pack with questions, answer options, correct answers, explanations, difficulty labels, quality feedback, and export formats.

UiPath is the orchestration and governance layer. The web dashboard is only the teacher-facing intake, review, and export surface. The real process is modeled in UiPath Maestro BPMN with Agent Builder agents, API Workflows, gateways, retry loops, and a human review User Task.

## Quickstart (Docker, one command)

No Python setup and no API key needed for the demo — without a key the
backend runs in deterministic local-fallback mode:

```bash
git clone https://github.com/alvi164/eduflow-ops.git
cd eduflow-ops
docker compose up --build
```

Then open the dashboard at <http://127.0.0.1:8080/web/> and check the API at
<http://127.0.0.1:5000/api/health>. To use real OpenAI responses, export
`OPENAI_API_KEY` in your shell (or a local, uncommitted `.env` next to
`docker-compose.yml`) before starting; never commit a real key.

## Demo / Sample Output

> Screenshots: _placeholder — add dashboard screenshots under `docs/` and
> link them here (intake form, pipeline tracker, quiz review, export)._

A full example quiz pack lives in
[`samples/sample_output.json`](samples/sample_output.json) (input:
[`samples/sample_input.md`](samples/sample_input.md)). Excerpt:

```json
{
  "metadata": {
    "title": "Newton's Laws of Motion Quiz Pack",
    "subject": "Physics",
    "difficulty": "mixed",
    "question_count": 10,
    "quality_score": 88
  },
  "questions": [
    {
      "id": "q1",
      "question": "Which statement best describes Newton's First Law?",
      "options": ["Objects resist changes in their state of motion unless acted on by an unbalanced force.", "..."],
      "answer": "Objects resist changes in their state of motion unless acted on by an unbalanced force.",
      "difficulty": "easy"
    }
  ]
}
```

Health check sample:

```bash
curl http://127.0.0.1:5000/api/health
# {"model": "gpt-4o", "ok": true, "openai_configured": false,
#  "service": "EduFlow AssessmentOps API"}
```

## UiPath Maestro BPMN Flow

```text
START
  |
  v
Intake & Content Ingestion
  |
  v
Topic Parser Agent
  |
  v
Gateway: Are topics clearly identified?
  |-- No --> Human Topic Clarification User Task --> Topic Parser Agent
  |
  v
Quiz Generator Agent
  |
  v
Quality Validator Agent
  |
  v
Gateway: Does quiz pass quality threshold?
  |-- No --> Rewrite Agent, max 2 retries --> Quality Validator Agent
  |
  v
Human Review & Approval User Task
  |
  v
Gateway: Reviewer decision?
  |-- Rejected --> Quiz Generator Agent with reviewer notes
  |
  v
Export & Delivery
  |
  v
END
```

## Core Features

- Teacher intake form for raw lesson notes, subject, and difficulty level.
- Live BPMN-style pipeline status tracker.
- Topic parsing and learning objective extraction using OpenAI GPT-4o.
- Quiz generation using OpenAI GPT-4o.
- Coded quality validator for coverage, difficulty balance, clarity, and completeness.
- Rewrite loop for weak quiz outputs with a maximum retry count.
- Human-in-the-loop review and approval through a UiPath User Task.
- Export to structured JSON and Markdown.
- Optional history screen for past quiz packs.

## UiPath Components Used

- [x] UiPath Maestro BPMN process
- [x] Agent Builder agent: Topic Parser
- [x] Agent Builder agent: Quiz Generator
- [x] Agent Builder agent: Rewrite Agent
- [x] Coded validator agent or coded workflow step
- [x] API Workflow for OpenAI calls
- [x] User Task for human review and approval
- [x] BPMN gateways for topic clarity, quality threshold, and reviewer decision
- [x] Retry loop for failed quality validation
- [x] Export and delivery task

## Repository Structure

```text
eduflow-ops/
|-- README.md
|-- LICENSE
|-- .gitignore
|-- ARCHITECTURE.md
|-- CONTRIBUTING.md
|-- SECURITY.md
|-- Dockerfile
|-- docker-compose.yml
|-- web/
|   |-- index.html
|   |-- styles.css
|   |-- app.js
|   `-- assets/
|       `-- logo.svg
|-- backend/
|   |-- server.py
|   |-- validation.py
|   |-- requirements.txt
|   `-- .env.example
|-- tests/
|   `-- test_server.py
|-- prompts/
|   |-- topic_parser.md
|   |-- quiz_generator.md
|   `-- rewrite_agent.md
|-- uipath/
|   |-- BPMN_FLOW_NOTES.md
|   |-- AGENT_BUILDER_GUIDE.md
|   `-- API_WORKFLOW_NOTES.md
|-- samples/
|   |-- sample_input.md
|   `-- sample_output.json
`-- docs/
    |-- CODING_AGENT_LOG.md
    |-- REFACTOR_PLAN.md
    |-- submission_checklist.md
    |-- devpost_description.md
    `-- presentation_outline.md
```

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/alvi164/eduflow-ops.git
cd eduflow-ops
```

### 2. Create a Python virtual environment

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
```

On macOS or Linux:

```bash
source .venv/bin/activate
```

### 3. Install backend dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure the OpenAI API key

Create a local `.env` file from the backend template:

```bash
copy .env.example .env
```

On macOS or Linux:

```bash
cp .env.example .env
```

Then add your key:

```env
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4o
```

Do not commit `.env`. The API key must stay on the backend or inside UiPath Orchestrator/Integration Service credentials. It must never be placed in frontend JavaScript.

### 5. Run the backend

```bash
python server.py
```

Expected local API URL:

```text
http://127.0.0.1:5000
```

### 6. Open the dashboard

Open `web/index.html` in a browser, or serve the `web/` folder with a simple static server:

```bash
python -m http.server 8080
```

Then open:

```text
http://127.0.0.1:8080/web/
```

## API Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Service status, model, and whether OpenAI is configured. |
| `POST /api/parse-topics` | Extract topics and learning objectives from raw lesson text. |
| `POST /api/generate-quiz` | Generate quiz questions, answers, explanations, and difficulty labels. |
| `POST /api/validate-quiz` | Run coded validation for quality, coverage, and balance. |
| `POST /api/rewrite-quiz` | Rewrite weak quiz output using validator feedback. |
| `POST /api/export` | Return final quiz pack as JSON and Markdown. |

## Manual UiPath Automation Cloud Setup

This repository includes the runnable prototype and implementation guides, but the following items must be configured manually in UiPath Automation Cloud:

1. Create the Maestro BPMN process from `uipath/BPMN_FLOW_NOTES.md`.
2. Create Agent Builder agents using the prompt files in `prompts/`.
3. Create API Workflows for OpenAI calls using `uipath/API_WORKFLOW_NOTES.md`.
4. Add User Tasks for topic clarification and quiz approval.
5. Configure secrets through UiPath Orchestrator assets or Integration Service credentials.
6. Connect the web dashboard trigger to the Maestro process.

## Demo Flow

1. Paste lesson notes into the intake screen.
2. Choose subject and difficulty level.
3. Submit the content.
4. Watch the BPMN stage tracker update from Intake to Export.
5. Review the generated quiz cards.
6. Approve, edit, or reject questions.
7. Export JSON or Markdown.

## Coding Agent Usage

This project intentionally documents coding-agent assistance for the UiPath AgentHack bonus criteria. Codex was used to help plan the repository structure, generate implementation files, draft documentation, and keep an evidence log.

Evidence is saved in [`docs/CODING_AGENT_LOG.md`](docs/CODING_AGENT_LOG.md).

Additional screenshots or terminal logs can be added under `docs/` during final submission preparation.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for setup, tests, and PR guidelines.
The backend split plan is in [`docs/REFACTOR_PLAN.md`](docs/REFACTOR_PLAN.md).

## Security Notes

See [`SECURITY.md`](SECURITY.md) for how to report vulnerabilities.

- Never commit `.env` or real API keys.
- Keep OpenAI calls in `backend/server.py` or UiPath API Workflows.
- Do not expose API keys in `web/app.js`.
- Use CORS only for the local dashboard origin during production hardening.
- Store UiPath secrets in Orchestrator assets or Integration Service connections.

## License

This project is released under the MIT License.
