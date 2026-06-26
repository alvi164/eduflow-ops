# UiPath Agent Builder Guide

This guide explains how to create the EduFlow AssessmentOps agents in UiPath Agent Builder.

The three AI agents are:

1. Topic Parser Agent
2. Quiz Generator Agent
3. Rewrite Agent

The Quality Validator is intentionally coded because quality gates should be deterministic.

## Before You Start

Prepare these files:

```text
prompts/topic_parser.md
prompts/quiz_generator.md
prompts/rewrite_agent.md
backend/server.py
```

Manual UiPath step: agent creation must be done in UiPath Automation Cloud.

## Agent 1: Topic Parser Agent

### Purpose

Extract topics, subtopics, objectives, confidence, and clarification needs from raw lesson notes.

### Create the Agent

1. Open UiPath Automation Cloud.
2. Go to **Agent Builder**.
3. Click **Create Agent**.
4. Set the name:

```text
Topic Parser Agent
```

5. Set the description:

```text
Extracts academic topics, subtopics, learning objectives, and clarification needs from raw lesson notes.
```

6. Paste the contents of:

```text
prompts/topic_parser.md
```

into the agent instructions.

### Input Fields

Create these input fields:

| Field Name | Type | Required | Description |
| --- | --- | --- | --- |
| `subject` | String | Yes | Subject selected by the teacher. |
| `content` | String | Yes | Raw lesson notes or chapter summary. |

### Output Fields

Create or document these output fields:

| Field Name | Type | Description |
| --- | --- | --- |
| `topics` | Array | Main extracted topics. |
| `subtopics` | Array | Topic-to-subtopic mapping. |
| `objectives` | Array | Learning objectives. |
| `confidence` | Number | 0-100 confidence score. |
| `clarification_needed` | Boolean | Whether human clarification is needed. |
| `clarification_question` | String | Question for human reviewer if needed. |
| `summary` | String | Short lesson summary. |

### Maestro Mapping

Map:

```text
lessonContent -> content
subject -> subject
```

Map outputs:

```text
topics -> topics
objectives -> objectives
confidence -> topicConfidence
clarification_needed -> clarificationNeeded
clarification_question -> clarificationNotes
```

### Test Input

```json
{
  "subject": "Physics",
  "content": "Newton's laws describe force and motion. The first law explains inertia. The second law connects force, mass, and acceleration. The third law describes action and reaction forces."
}
```

### Expected Result

The agent should return Newton's laws, force, inertia, acceleration, and action-reaction pairs as structured JSON.

## Agent 2: Quiz Generator Agent

### Purpose

Generate structured multiple-choice questions from topics and objectives.

### Create the Agent

1. Open **Agent Builder**.
2. Click **Create Agent**.
3. Set the name:

```text
Quiz Generator Agent
```

4. Set the description:

```text
Generates reviewer-ready multiple-choice quiz questions from parsed topics and learning objectives.
```

5. Paste the contents of:

```text
prompts/quiz_generator.md
```

into the agent instructions.

### Input Fields

| Field Name | Type | Required | Description |
| --- | --- | --- | --- |
| `subject` | String | Yes | Subject name. |
| `topics` | Array | Yes | Topics from Topic Parser Agent. |
| `objectives` | Array | Yes | Learning objectives. |
| `difficulty` | String | Yes | `easy`, `medium`, `hard`, or `mixed`. |
| `count` | Number | Yes | Number of questions to create. |
| `reviewerNotes` | String | No | Human reviewer notes when looping after rejection. |

### Output Fields

| Field Name | Type | Description |
| --- | --- | --- |
| `questions` | Array | Generated quiz questions. |
| `quality_score` | Number | Agent-estimated quality score. |
| `generation_notes` | String | Notes about coverage and balance. |

### Maestro Mapping

Map:

```text
subject -> subject
topics -> topics
objectives -> objectives
difficulty -> difficulty
questionCount -> count
reviewerNotes -> reviewerNotes
```

Map outputs:

```text
questions -> questions
quality_score -> optionalGenerationScore
generation_notes -> generationNotes
```

### Test Input

```json
{
  "subject": "Physics",
  "topics": ["Newton's First Law", "Newton's Second Law", "Newton's Third Law"],
  "objectives": ["Explain inertia", "Apply F = ma", "Identify action-reaction pairs"],
  "difficulty": "mixed",
  "count": 10
}
```

### Expected Result

The agent should return 10 multiple-choice questions with exactly four options each.

## Agent 3: Rewrite Agent

### Purpose

Improve weak quiz questions using validator feedback.

### Create the Agent

1. Open **Agent Builder**.
2. Click **Create Agent**.
3. Set the name:

```text
Rewrite Agent
```

4. Set the description:

```text
Rewrites weak quiz questions based on coded validator feedback while preserving structure and topic coverage.
```

5. Paste the contents of:

```text
prompts/rewrite_agent.md
```

into the agent instructions.

### Input Fields

| Field Name | Type | Required | Description |
| --- | --- | --- | --- |
| `questions` | Array | Yes | Current quiz questions. |
| `feedback` | Array | Yes | Validator feedback messages. |
| `topics` | Array | No | Original topic list. |

### Output Fields

| Field Name | Type | Description |
| --- | --- | --- |
| `questions` | Array | Rewritten quiz questions. |
| `rewrite_notes` | Array | Summary of improvements made. |

### Maestro Mapping

Map:

```text
questions -> questions
validatorFeedback -> feedback
topics -> topics
```

Map outputs:

```text
questions -> questions
rewrite_notes -> rewriteNotes
```

After this task, increment:

```text
rewriteAttempts = rewriteAttempts + 1
```

Then route back to the Quality Validator task.

## Coded Agent: Quality Validator

### Why This Should Be Coded

Quality validation should not depend only on another AI response. A coded validator gives predictable scores and repeatable gateway decisions.

### Suggested Name

```text
Quality Validator Agent
```

### Implementation Options

Option A: UiPath coded workflow.

- Implement validation logic directly in UiPath.
- Return score and feedback.

Option B: API Workflow calling backend endpoint.

- Call:

```text
POST /api/validate-quiz
```

- Use the validation logic in `backend/server.py`.

### Validation Checks

- Question text is not empty.
- Four answer options exist.
- Correct answer matches one option.
- Explanation exists.
- Difficulty is valid.
- Difficulty distribution is balanced.
- Topic coverage is acceptable.
- Duplicate questions are detected.

### Output Fields

| Field Name | Type | Description |
| --- | --- | --- |
| `passed` | Boolean | Whether score is at least 70. |
| `score` | Number | 0-100 quality score. |
| `feedback` | Array | Human-readable feedback. |
| `difficulty_breakdown` | Object | Count by difficulty. |
| `topic_coverage_count` | Number | Number of covered topics. |

## Recommended Agent Settings

Use these general settings where available:

| Setting | Recommended Value |
| --- | --- |
| Model | GPT-4o or UiPath-supported equivalent |
| Temperature | Low to medium |
| Output mode | JSON |
| Tool access | Only required API Workflow tools |
| Human escalation | Enabled through Maestro User Tasks |

## Testing Checklist

- [ ] Topic Parser returns valid JSON.
- [ ] Topic Parser sets clarification when content is vague.
- [ ] Quiz Generator returns exactly requested question count.
- [ ] Quiz Generator uses exactly four options per question.
- [ ] Rewrite Agent fixes validator issues.
- [ ] Quality Validator returns repeatable scores.
- [ ] Maestro gateways read agent outputs correctly.

## Demo Talking Point

Use this wording in the demo:

```text
The agents do specialized language work, but Maestro controls when they run,
what happens if they fail, and when a human must approve the result.
```
