# UiPath API Workflow Notes

This guide explains how to wire OpenAI calls and backend prototype endpoints through UiPath API Workflows.

In the local prototype, `backend/server.py` calls OpenAI directly. In the UiPath-orchestrated version, UiPath API Workflows can call OpenAI or the backend endpoints as governed workflow steps.

## Recommended Approach for Hackathon Demo

Use two layers:

1. Local prototype backend for working demo:

```text
web dashboard -> backend/server.py -> OpenAI
```

2. UiPath architecture explanation for Track 2:

```text
Maestro BPMN -> API Workflow -> OpenAI Responses API
```

This lets you show a working prototype while still presenting the correct UiPath orchestration design.

## Security Requirement

Never place the OpenAI API key in:

- `web/app.js`
- `web/index.html`
- screenshots
- GitHub README
- prompt files
- demo slides

Store the key in:

- `backend/.env` for local prototype
- UiPath Orchestrator Asset for UiPath implementation
- UiPath Integration Service credential if available

## API Workflow 1: OpenAI Topic Parser Call

### Workflow Name

```text
OpenAI - Topic Parser
```

### Purpose

Send lesson text and subject to OpenAI and return structured topics and objectives.

### HTTP Request

Method:

```text
POST
```

URL:

```text
https://api.openai.com/v1/responses
```

Headers:

```text
Authorization: Bearer <OpenAI API Key from UiPath secret>
Content-Type: application/json
```

### Request Body Template

```json
{
  "model": "gpt-4o",
  "input": [
    {
      "role": "developer",
      "content": [
        {
          "type": "input_text",
          "text": "<contents of prompts/topic_parser.md>"
        }
      ]
    },
    {
      "role": "user",
      "content": [
        {
          "type": "input_text",
          "text": "{\"subject\":\"{{subject}}\",\"content\":\"{{lessonContent}}\"}"
        }
      ]
    }
  ],
  "text": {
    "format": {
      "type": "json_object"
    }
  }
}
```

### Response Mapping

Map parsed JSON fields:

| Response Field | Maestro Variable |
| --- | --- |
| `topics` | `topics` |
| `objectives` | `objectives` |
| `confidence` | `topicConfidence` |
| `clarification_needed` | `clarificationNeeded` |
| `clarification_question` | `clarificationNotes` |

## API Workflow 2: OpenAI Quiz Generator Call

### Workflow Name

```text
OpenAI - Quiz Generator
```

### Purpose

Generate structured multiple-choice questions from topics and objectives.

### HTTP Request

```text
POST https://api.openai.com/v1/responses
```

### Request Body Template

```json
{
  "model": "gpt-4o",
  "input": [
    {
      "role": "developer",
      "content": [
        {
          "type": "input_text",
          "text": "<contents of prompts/quiz_generator.md>"
        }
      ]
    },
    {
      "role": "user",
      "content": [
        {
          "type": "input_text",
          "text": "{\"subject\":\"{{subject}}\",\"topics\":{{topics}},\"objectives\":{{objectives}},\"difficulty\":\"{{difficulty}}\",\"count\":{{questionCount}}}"
        }
      ]
    }
  ],
  "text": {
    "format": {
      "type": "json_object"
    }
  }
}
```

### Response Mapping

| Response Field | Maestro Variable |
| --- | --- |
| `questions` | `questions` |
| `quality_score` | `optionalGenerationScore` |
| `generation_notes` | `generationNotes` |

## API Workflow 3: OpenAI Rewrite Agent Call

### Workflow Name

```text
OpenAI - Rewrite Agent
```

### Purpose

Improve weak quiz questions using coded validator feedback.

### HTTP Request

```text
POST https://api.openai.com/v1/responses
```

### Request Body Template

```json
{
  "model": "gpt-4o",
  "input": [
    {
      "role": "developer",
      "content": [
        {
          "type": "input_text",
          "text": "<contents of prompts/rewrite_agent.md>"
        }
      ]
    },
    {
      "role": "user",
      "content": [
        {
          "type": "input_text",
          "text": "{\"questions\":{{questions}},\"feedback\":{{validatorFeedback}},\"topics\":{{topics}}}"
        }
      ]
    }
  ],
  "text": {
    "format": {
      "type": "json_object"
    }
  }
}
```

### Response Mapping

| Response Field | Maestro Variable |
| --- | --- |
| `questions` | `questions` |
| `rewrite_notes` | `rewriteNotes` |

## API Workflow 4: Local Backend Topic Parser Endpoint

If you want UiPath to call the prototype backend instead of OpenAI directly:

### Workflow Name

```text
Backend - Parse Topics
```

### Request

```text
POST http://127.0.0.1:5000/api/parse-topics
```

Body:

```json
{
  "content": "{{lessonContent}}",
  "subject": "{{subject}}"
}
```

### Response Mapping

Same as Topic Parser output.

## API Workflow 5: Local Backend Quiz Generator Endpoint

### Workflow Name

```text
Backend - Generate Quiz
```

### Request

```text
POST http://127.0.0.1:5000/api/generate-quiz
```

Body:

```json
{
  "topics": {{topics}},
  "objectives": {{objectives}},
  "subject": "{{subject}}",
  "difficulty": "{{difficulty}}",
  "count": {{questionCount}}
}
```

## API Workflow 6: Local Backend Validator Endpoint

### Workflow Name

```text
Backend - Validate Quiz
```

### Request

```text
POST http://127.0.0.1:5000/api/validate-quiz
```

Body:

```json
{
  "questions": {{questions}}
}
```

### Response Mapping

| Response Field | Maestro Variable |
| --- | --- |
| `passed` | `validationPassed` |
| `score` | `qualityScore` |
| `feedback` | `validatorFeedback` |
| `difficulty_breakdown` | `difficultyBreakdown` |
| `topic_coverage_count` | `topicCoverageCount` |

## API Workflow 7: Local Backend Export Endpoint

### Workflow Name

```text
Backend - Export Quiz Pack
```

### Request

```text
POST http://127.0.0.1:5000/api/export
```

Body:

```json
{
  "questions": {{questions}},
  "metadata": {
    "subject": "{{subject}}",
    "difficulty": "{{difficulty}}",
    "quality_score": {{qualityScore}}
  }
}
```

### Response Mapping

| Response Field | Maestro Variable |
| --- | --- |
| `json` | `exportJson` |
| `markdown` | `exportMarkdown` |

## Error Handling

Configure API Workflows to handle:

| Error | Handling |
| --- | --- |
| 400 Bad Request | Route to human review or show validation message. |
| 401 Missing API Key | Stop process and alert admin. |
| 429 Quota/Rate Limit | Retry once, then escalate. |
| 500 Server Error | Retry once, then human review. |
| Invalid JSON | Route to Rewrite Agent or human review. |

## UiPath Secret Setup

Recommended:

1. Open UiPath Orchestrator.
2. Go to **Assets**.
3. Create a credential or text asset named:

```text
OpenAI_API_Key
```

4. Store the real API key there.
5. Reference this asset in API Workflows.

Manual UiPath step: do not paste the key into process documentation or GitHub files.

## Testing Plan

Test in this order:

1. API Workflow with small hardcoded lesson text.
2. Topic Parser Agent with API Workflow output.
3. Quiz Generator Agent with fixed topics.
4. Validator endpoint with sample questions.
5. Rewrite Agent with intentionally bad questions.
6. Full Maestro process happy path.
7. Low-quality rewrite path.
8. Human rejection loop.

## Demo Talking Point

Use this wording:

```text
The API Workflows make OpenAI calls governed UiPath process steps.
The key is stored as a UiPath secret, and Maestro decides what happens
after each response.
```
