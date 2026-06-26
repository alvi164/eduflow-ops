# UiPath Maestro BPMN Flow Notes

This guide explains how to model EduFlow AssessmentOps as a UiPath Maestro BPMN process for the UiPath AgentHack 2026 Track 2 submission.

The goal is to show that UiPath Maestro is the orchestration and governance layer for the complete educational content operations workflow.

## Process Name

```text
EduFlow AssessmentOps - Quiz Pack Governance
```

## Process Objective

Convert raw lesson notes into a validated, reviewer-approved quiz pack using:

- AI agents for topic parsing, quiz generation, and rewrite.
- Coded validation for deterministic quality scoring.
- Human User Tasks for clarification and approval.
- BPMN gateways for business decisions.
- Export task for JSON and Markdown delivery.

## Suggested Process Variables

Create these process variables in Maestro:

| Variable | Type | Purpose |
| --- | --- | --- |
| `lessonContent` | String | Raw lesson notes submitted by teacher. |
| `subject` | String | Subject selected in dashboard or form. |
| `difficulty` | String | Desired difficulty mode, usually `mixed`. |
| `questionCount` | Number | Number of questions to generate. |
| `topics` | Object/JSON | Topics returned by Topic Parser Agent. |
| `objectives` | Object/JSON | Learning objectives returned by Topic Parser Agent. |
| `topicConfidence` | Number | Confidence score from topic parser. |
| `clarificationNeeded` | Boolean | Whether topic clarification is required. |
| `clarificationNotes` | String | Human clarification notes. |
| `questions` | Object/JSON | Generated quiz question array. |
| `qualityScore` | Number | Score from coded validator. |
| `validatorFeedback` | Object/JSON | Validator feedback messages. |
| `rewriteAttempts` | Number | Number of rewrite attempts. |
| `reviewerDecision` | String | `approved`, `rejected`, or `needs_edits`. |
| `reviewerNotes` | String | Human reviewer notes. |
| `exportJson` | String | Final JSON export. |
| `exportMarkdown` | String | Final Markdown export. |

## Full BPMN Flow

```text
START EVENT
  |
  v
Task 1: Intake & Content Ingestion
  |
  v
Task 2: Topic Parser Agent
  |
  v
Gateway 1: Are topics clearly identified?
  |-- NO --> User Task: Topic Clarification --> Task 2
  |
 YES
  |
  v
Task 3: Quiz Generator Agent
  |
  v
Task 4: Quality Validator Agent
  |
  v
Gateway 2: Does quiz pass quality threshold?
  |-- NO and retries < 2 --> Task 5: Rewrite Agent --> Task 4
  |-- NO and retries >= 2 --> Task 6: Human Review & Approval
  |
 YES
  |
  v
Task 6: Human Review & Approval
  |
  v
Gateway 3: Reviewer decision?
  |-- REJECTED --> Task 3
  |-- NEEDS_EDITS --> Task 4
  |-- APPROVED --> Task 7
  |
  v
Task 7: Export & Delivery
  |
  v
END EVENT
```

## Step-by-Step Maestro Setup

### 1. Create a New Maestro Process

1. Open UiPath Automation Cloud.
2. Go to **Maestro**.
3. Select **New Process**.
4. Name the process:

```text
EduFlow AssessmentOps - Quiz Pack Governance
```

5. Choose BPMN 2.0 style modeling.
6. Add the process variables listed above.

Manual UiPath step: this must be done inside UiPath Automation Cloud.

## Task 1: Intake & Content Ingestion

### Type

```text
Start Event + Form/API Trigger
```

### Purpose

Collect lesson notes and teacher preferences.

### Inputs

- `lessonContent`
- `subject`
- `difficulty`
- `questionCount`

### Implementation Options

Option A: Trigger from the local web dashboard.

- Dashboard sends payload to backend.
- Backend or integration layer triggers the Maestro process.

Option B: Use a UiPath Form directly.

- Create a form with a large text area for lesson notes.
- Add subject dropdown.
- Add difficulty dropdown.
- Add question count number input.

### Validation

Require:

- `lessonContent` length >= 100 characters.
- `subject` is not empty.
- `questionCount` is between 1 and 25.

## Task 2: Topic Parser Agent

### Type

```text
Agent Builder Agent Task
```

### Agent Name

```text
Topic Parser Agent
```

### Purpose

Extract topics, subtopics, learning objectives, confidence, and clarification needs.

### Input Mapping

| Agent Field | Process Variable |
| --- | --- |
| `content` | `lessonContent` |
| `subject` | `subject` |

### Output Mapping

| Agent Output | Process Variable |
| --- | --- |
| `topics` | `topics` |
| `objectives` | `objectives` |
| `confidence` | `topicConfidence` |
| `clarification_needed` | `clarificationNeeded` |
| `clarification_question` | `clarificationNotes` |

### Prompt Source

```text
prompts/topic_parser.md
```

## Gateway 1: Are Topics Clearly Identified?

### Type

```text
Exclusive Gateway
```

### Continue Condition

```text
clarificationNeeded == false
AND topicConfidence >= 70
AND topics.length >= 3
AND objectives.length >= 2
```

### Clarification Condition

```text
clarificationNeeded == true
OR topicConfidence < 70
OR topics.length < 3
```

## User Task: Topic Clarification

### Type

```text
UiPath User Task
```

### Purpose

Ask a human reviewer or teacher to clarify vague lesson content.

### Form Fields

| Field | Type | Notes |
| --- | --- | --- |
| Lesson Content | Read-only text area | Show submitted notes. |
| Parser Question | Read-only text | Show clarification question. |
| Clarification Notes | Text area | Human response. |
| Submit | Button | Continue process. |

### After Completion

Append clarification notes to `lessonContent` and loop back to **Topic Parser Agent**.

## Task 3: Quiz Generator Agent

### Type

```text
Agent Builder Agent Task
```

### Agent Name

```text
Quiz Generator Agent
```

### Purpose

Generate structured quiz questions with options, answers, explanations, difficulty tags, and topic tags.

### Input Mapping

| Agent Field | Process Variable |
| --- | --- |
| `topics` | `topics` |
| `objectives` | `objectives` |
| `difficulty` | `difficulty` |
| `count` | `questionCount` |
| `reviewerNotes` | `reviewerNotes` |

### Output Mapping

| Agent Output | Process Variable |
| --- | --- |
| `questions` | `questions` |
| `quality_score` | Optional initial quality estimate |
| `generation_notes` | Optional notes |

### Prompt Source

```text
prompts/quiz_generator.md
```

## Task 4: Quality Validator Agent

### Type

```text
Coded Agent or Coded Workflow Task
```

### Purpose

Validate generated quiz quality deterministically.

### Input

```text
questions
```

### Output

```text
qualityScore
validatorFeedback
passed
```

### Validation Rules

- Every question has a non-empty question text.
- Every question has exactly four options.
- Correct answer matches one option.
- Every question has explanation text.
- Difficulty is one of `easy`, `medium`, `hard`.
- Difficulty distribution is acceptable.
- Topic coverage is acceptable.
- Duplicate questions are flagged.

### Prototype Reference

```text
backend/server.py
validate_questions()
```

## Gateway 2: Does Quiz Pass Quality Threshold?

### Type

```text
Exclusive Gateway
```

### Pass Condition

```text
qualityScore >= 70
```

### Rewrite Condition

```text
qualityScore < 70
AND rewriteAttempts < 2
```

### Escalation Condition

```text
qualityScore < 70
AND rewriteAttempts >= 2
```

## Task 5: Rewrite Agent

### Type

```text
Agent Builder Agent Task
```

### Agent Name

```text
Rewrite Agent
```

### Purpose

Improve weak quiz items using validator feedback.

### Input Mapping

| Agent Field | Process Variable |
| --- | --- |
| `questions` | `questions` |
| `feedback` | `validatorFeedback` |
| `topics` | `topics` |

### Output Mapping

| Agent Output | Process Variable |
| --- | --- |
| `questions` | `questions` |
| `rewrite_notes` | Optional notes |

### After Completion

Increment:

```text
rewriteAttempts = rewriteAttempts + 1
```

Then loop back to **Quality Validator Agent**.

### Prompt Source

```text
prompts/rewrite_agent.md
```

## Task 6: Human Review & Approval

### Type

```text
UiPath User Task
```

### Purpose

Allow a human reviewer to approve, edit, or reject the generated quiz pack.

### Form Fields

| Field | Type | Notes |
| --- | --- | --- |
| Quiz Questions | Editable table or JSON viewer | Show all generated questions. |
| Quality Score | Read-only number | Show validator score. |
| Validator Feedback | Read-only list | Show issues and recommendations. |
| Reviewer Notes | Text area | Required if rejecting. |
| Decision | Dropdown | `approved`, `rejected`, `needs_edits`. |

### Output Mapping

| Form Output | Process Variable |
| --- | --- |
| Edited questions | `questions` |
| Decision | `reviewerDecision` |
| Reviewer notes | `reviewerNotes` |

## Gateway 3: Reviewer Decision

### Type

```text
Exclusive Gateway
```

### Approved Condition

```text
reviewerDecision == "approved"
```

### Rejected Condition

```text
reviewerDecision == "rejected"
```

Loop back to **Quiz Generator Agent** with `reviewerNotes`.

### Needs Edits Condition

```text
reviewerDecision == "needs_edits"
```

Loop back to **Quality Validator Agent** after reviewer edits.

## Task 7: Export & Delivery

### Type

```text
Service Task / API Workflow / Coded Workflow
```

### Purpose

Create final JSON and Markdown versions of the approved quiz pack.

### Input

- `questions`
- `subject`
- `difficulty`
- `topics`
- `objectives`
- `qualityScore`

### Output

- `exportJson`
- `exportMarkdown`

### Prototype Reference

```text
POST /api/export
```

## End Event

The process ends after export artifacts are generated and delivered to the dashboard or teacher.

## How to Trigger the Flow from the Web Form

For hackathon demo purposes, use one of these approaches:

### Option A: Local Prototype Mode

The web dashboard calls `backend/server.py` directly:

```text
web/app.js -> Flask API -> OpenAI / validator / export
```

This is easiest for the recorded demo.

### Option B: UiPath-Orchestrated Mode

The web dashboard sends the intake payload to a UiPath process trigger endpoint:

```text
web/app.js -> UiPath API trigger -> Maestro BPMN process
```

The Maestro process then calls Agent Builder and API Workflows.

This is the strongest Track 2 architecture and should be described in the demo video.

## Demo Script Notes

During the demo, say:

```text
The dashboard is the teacher interface, but UiPath Maestro owns the process.
Each stage is modeled as a BPMN task or gateway.
AI agents handle language work, coded validation handles quality scoring,
and a UiPath User Task keeps the human reviewer in control.
```

## Manual UiPath Checklist

- [ ] Create the Maestro BPMN process.
- [ ] Add process variables.
- [ ] Add Start Event.
- [ ] Add Intake task.
- [ ] Add Topic Parser Agent task.
- [ ] Add topic clarity gateway.
- [ ] Add topic clarification User Task.
- [ ] Add Quiz Generator Agent task.
- [ ] Add Quality Validator coded task.
- [ ] Add quality threshold gateway.
- [ ] Add Rewrite Agent task.
- [ ] Add Human Review User Task.
- [ ] Add reviewer decision gateway.
- [ ] Add Export & Delivery task.
- [ ] Add End Event.
- [ ] Test happy path.
- [ ] Test rewrite path.
- [ ] Test human rejection path.
