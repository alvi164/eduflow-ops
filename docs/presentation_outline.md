# Presentation Outline: EduFlow AssessmentOps

Use this 8-slide outline for the UiPath AgentHack presentation deck.

## Slide 1: Title + Problem Statement

**Title:** EduFlow AssessmentOps  
**Subtitle:** Governed quiz-pack generation with UiPath Maestro BPMN

Include:

- Your name: Syad Mehedi Hasan Alvi
- United International University, Dhaka, Bangladesh
- Track: UiPath Maestro BPMN
- Problem: teachers spend hours manually converting lesson materials into validated quizzes

Speaker note:

```text
EduFlow AssessmentOps solves a real educational operations problem: turning raw lesson notes into quality-controlled quiz packs with human review.
```

## Slide 2: Solution Overview

Show:

- Raw lesson notes go in.
- UiPath Maestro coordinates agents, validation, review, and export.
- Approved JSON and Markdown quiz packs come out.

Key message:

```text
This is not a standalone ChatGPT app. UiPath Maestro is the orchestration and governance layer.
```

## Slide 3: Architecture Diagram

Draw this:

```text
Teacher Dashboard
   |
   v
UiPath Maestro BPMN
   |-- Topic Parser Agent
   |-- Quiz Generator Agent
   |-- Quality Validator Agent
   |-- Rewrite Agent
   |-- Human Review User Task
   `-- Export Task
   |
   v
JSON + Markdown Quiz Pack
```

Also show:

- OpenAI GPT-4o used inside agent/API workflow steps.
- Backend Flask prototype used for local demo.
- Human reviewer stays in the loop.

## Slide 4: BPMN Workflow Walkthrough

Show the BPMN path:

```text
Start -> Intake -> Topic Parser -> Topic Gateway
-> Quiz Generator -> Validator -> Quality Gateway
-> Rewrite Loop if needed -> Human Review
-> Reviewer Gateway -> Export -> End
```

Highlight:

- Topic clarification User Task
- Quality threshold gateway
- Max two rewrite retries
- Human approval before export

## Slide 5: Live Demo Highlights

Demo sequence:

1. Paste sample lesson notes.
2. Click Generate Quiz.
3. Show pipeline tracker moving through stages.
4. Show generated quiz cards.
5. Show quality score and validator feedback.
6. Approve all questions.
7. Export JSON and Markdown.

What to say:

```text
The dashboard simulates the teacher and reviewer experience, while the BPMN documentation shows how this is governed in UiPath Maestro.
```

## Slide 6: Business Value and ROI

Include:

- Saves teacher preparation time.
- Improves consistency of quiz packs.
- Adds quality checks before content reaches students.
- Keeps humans in control of final approval.
- Useful for schools, universities, tutoring centers, and edtech content teams.

ROI example:

```text
If one teacher saves 30 minutes per quiz pack and creates 8 packs per month, the workflow saves 4 hours per teacher per month.
```

## Slide 7: Coding Agent Bonus Evidence

Show:

- `CODING_AGENT_LOG.md`
- Commit history
- Screenshots of Codex conversation or terminal outputs
- Files generated with Codex help

Key point:

```text
Codex assisted with code generation, documentation, prompt design, and repository structure. Evidence is documented in the repo.
```

## Slide 8: Team + Next Steps

Include:

- Syad Mehedi Hasan Alvi
- CSE student, United International University
- Beginner UiPath builder, intermediate Python developer

Next steps:

- Deploy backend.
- Connect dashboard trigger to UiPath Maestro process.
- Build full UiPath User Task forms.
- Add LMS integrations.
- Add analytics for repeated quiz quality trends.

Closing statement:

```text
EduFlow AssessmentOps shows how UiPath Maestro can govern agentic educational workflows from intake to human-approved delivery.
```
