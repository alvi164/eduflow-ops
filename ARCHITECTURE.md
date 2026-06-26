# EduFlow AssessmentOps Architecture

EduFlow AssessmentOps is designed as a governed educational content operations workflow. The web app collects and displays work, the backend provides prototype APIs, OpenAI handles language reasoning inside controlled agent steps, and UiPath Maestro BPMN orchestrates the complete business process.

## Architecture Goals

- Make quiz-pack creation predictable, reviewable, and repeatable.
- Use UiPath Maestro BPMN as the process owner and governance layer.
- Keep OpenAI API calls behind backend services or UiPath API Workflows.
- Include coded validation so quality decisions are not based only on LLM output.
- Add human review before final export.
- Produce practical deliverables: JSON quiz packs and Markdown quiz packs.

## High-Level System Diagram

```text
Teacher / Reviewer
       |
       v
Web Dashboard
Intake, status, quiz review, export
       |
       v
Backend API Prototype
Flask endpoints, validator logic, export formatting
       |
       +----------------------------+
       |                            |
       v                            v
OpenAI GPT-4o API             UiPath Maestro BPMN
Topic parser, quiz             Process orchestration,
generator, rewrite agent        gateways, retry loop,
                               User Tasks, governance
       |                            |
       +-------------+--------------+
                     |
                     v
Approved Quiz Pack
JSON + Markdown export
```

## Production-Style UiPath Architecture

For the hackathon demo, the web app and backend can run locally. In the intended UiPath architecture, UiPath Maestro owns the end-to-end process and calls agents/API workflows as governed process tasks.

```text
Web Intake Form
  |
  | Trigger process instance
  v
UiPath Maestro BPMN Process
  |
  |-- Agent Builder: Topic Parser
  |-- Gateway: Topic clarity decision
  |-- User Task: Topic clarification if needed
  |-- Agent Builder: Quiz Generator
  |-- Coded Agent / Coded Workflow: Quality Validator
  |-- Gateway: Quality threshold decision
  |-- Agent Builder: Rewrite Agent
  |-- User Task: Human review and approval
  |-- Gateway: Reviewer decision
  `-- Export & Delivery task
```

## Component Responsibilities

| Component | Responsibility |
| --- | --- |
| `web/index.html` | Teacher dashboard shell and all screens. |
| `web/styles.css` | Responsive dark SaaS-style UI. |
| `web/app.js` | Intake validation, pipeline state updates, review actions, export downloads. |
| `backend/server.py` | Lightweight Flask API for local prototype and demo. |
| `prompts/*.md` | Prompt contracts for UiPath Agent Builder and backend OpenAI calls. |
| `uipath/*.md` | Step-by-step implementation guides for Maestro, Agent Builder, and API Workflows. |
| `samples/*` | Demo lesson input and expected quiz output. |
| `docs/*` | Devpost, presentation, and final submission materials. |

## Data Flow

### 1. Intake

The teacher enters:

- Raw lesson notes or chapter summary.
- Subject, such as Physics.
- Difficulty mode, such as mixed.
- Desired question count.

The dashboard validates that the lesson text is at least 100 characters before sending it to the process.

### 2. Topic Parsing

The Topic Parser Agent extracts:

- Main topics.
- Subtopics.
- Learning objectives.
- Confidence score.
- Clarification questions if the lesson text is too vague.

In UiPath Maestro, a gateway checks whether topics are clearly identified. If not, the process creates a User Task for human clarification.

### 3. Quiz Generation

The Quiz Generator Agent creates:

- Multiple-choice questions.
- Four answer options per question.
- Correct answer.
- Explanation.
- Difficulty tag.
- Topic tag.

The agent is instructed to return strict JSON so downstream validation and export steps can process it reliably.

### 4. Quality Validation

The coded validator checks:

- Required fields exist.
- Each question has exactly four options.
- Correct answer is present in the options.
- Difficulty distribution is reasonably balanced.
- Topic coverage is adequate.
- Explanations are present.
- Duplicate or near-empty questions are flagged.

The validator returns:

```json
{
  "passed": true,
  "score": 87,
  "feedback": [
    "Difficulty balance is acceptable.",
    "All questions include explanations."
  ]
}
```

### 5. Rewrite Loop

If the quality score is below 70, the BPMN process routes the quiz to the Rewrite Agent. The Rewrite Agent receives the validator feedback and improves the weak items.

The process allows a maximum of two rewrite retries. After that, it escalates to the human reviewer instead of looping forever.

### 6. Human Review

The reviewer can:

- Approve all questions.
- Edit individual questions.
- Reject individual questions.
- Reject the full quiz pack and send notes back to quiz generation.

This step is modeled as a UiPath User Task.

### 7. Export

After approval, the export task creates:

- Structured JSON for integrations or LMS use.
- Markdown for teachers and human-readable review.

## Backend API Contracts

### `POST /api/parse-topics`

Input:

```json
{
  "content": "Raw lesson text...",
  "subject": "Physics"
}
```

Output:

```json
{
  "topics": ["Newton's First Law", "Force", "Acceleration"],
  "objectives": ["Explain inertia", "Apply F = ma"]
}
```

### `POST /api/generate-quiz`

Input:

```json
{
  "topics": ["Inertia", "Force", "Acceleration"],
  "difficulty": "mixed",
  "count": 10
}
```

Output:

```json
{
  "questions": [],
  "quality_score": 85
}
```

### `POST /api/validate-quiz`

Input:

```json
{
  "questions": []
}
```

Output:

```json
{
  "passed": true,
  "score": 87,
  "feedback": []
}
```

### `POST /api/rewrite-quiz`

Input:

```json
{
  "questions": [],
  "feedback": ["Question 3 has unclear wording."]
}
```

Output:

```json
{
  "questions": []
}
```

### `POST /api/export`

Input:

```json
{
  "questions": [],
  "metadata": {
    "subject": "Physics",
    "difficulty": "mixed"
  }
}
```

Output:

```json
{
  "json": "{...}",
  "markdown": "# Quiz Pack..."
}
```

## BPMN Gateway Logic

### Gateway 1: Are topics clearly identified?

Continue when:

- At least three topics are found.
- At least two learning objectives are found.
- Topic parser confidence is 70 or higher.

Escalate to human when:

- Lesson notes are too short.
- Topics are vague.
- The parser asks for clarification.

### Gateway 2: Does quiz pass quality threshold?

Continue when:

- Validator score is 70 or higher.
- Required fields are complete.
- Difficulty distribution is acceptable.

Rewrite when:

- Score is below 70.
- Required fields are missing.
- Multiple questions fail clarity or coverage checks.

Escalate when:

- Rewrite has already been attempted twice.

### Gateway 3: Reviewer decision?

Approved:

- Continue to export.

Rejected:

- Loop back to quiz generation with reviewer notes.

Needs edits:

- Allow reviewer edits and re-run validation before approval.

## Security Model

- `OPENAI_API_KEY` must live in `backend/.env` for local development.
- Real keys must never be committed.
- Frontend JavaScript must never contain API keys.
- UiPath production secrets should be stored in Orchestrator assets or Integration Service credentials.
- API responses should return friendly errors for missing keys, quota limits, and malformed input.

## Exception Handling

| Failure | Handling |
| --- | --- |
| Missing API key | Return clear backend error and show dashboard warning. |
| OpenAI quota exceeded | Return quota-specific error and route to retry/escalation. |
| Invalid JSON from AI | Retry once or route to rewrite/human review. |
| Low validator score | Trigger rewrite loop. |
| Too many rewrites | Escalate to human reviewer. |
| Reviewer rejection | Loop back to quiz generation with notes. |

## Hackathon Judging Alignment

### Business Impact & Adoption Potential

The project reduces repetitive teacher workload and improves quiz consistency through a governed workflow that could be adopted by schools, tutoring centers, universities, and edtech teams.

### Platform Usage

The architecture uses UiPath Maestro BPMN, Agent Builder, API Workflows, coded validation, gateways, and User Tasks. UiPath coordinates the complete process.

### Technical Execution

The workflow separates AI reasoning, coded validation, human judgment, and export formatting. This makes the system more reliable than a single prompt-based chatbot.

### Completeness of Delivery

The repository includes app code, backend APIs, prompt contracts, UiPath implementation notes, samples, Devpost text, and presentation structure.

### Creativity & Innovation

The project treats quiz creation as an educational operations process instead of a simple generation task. The combination of BPMN governance, AI agents, quality scoring, and human approval makes it distinct.

## Manual UiPath Work Required

The following cannot be completed only in code and must be configured in UiPath Automation Cloud:

1. Create the Maestro BPMN process.
2. Add process variables for lesson text, topics, quiz questions, validator score, reviewer notes, and export output.
3. Create Agent Builder agents for Topic Parser, Quiz Generator, and Rewrite Agent.
4. Create a coded validator step or coded agent.
5. Create API Workflows for OpenAI requests.
6. Add User Tasks for topic clarification and quiz review.
7. Configure gateways and loop conditions.
8. Add secure OpenAI credentials through UiPath-managed secrets.
