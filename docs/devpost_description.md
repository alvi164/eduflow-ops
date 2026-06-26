# Devpost Description: EduFlow AssessmentOps

## Project Title

EduFlow AssessmentOps

## Business Problem

Teachers, tutors, and academic content creators spend hours turning lesson notes into structured quizzes. The process is repetitive, difficult to quality-check, and often lacks consistent difficulty balance or topic coverage. Schools and tutoring teams need a governed workflow that keeps humans in control while automating the repetitive content operations work.

## Solution Description

EduFlow AssessmentOps is an agentic educational content operations system orchestrated by UiPath Maestro BPMN. It takes raw lesson notes or chapter summaries and transforms them into validated, reviewer-approved quiz packs. UiPath coordinates the full process, including topic parsing, quiz generation, coded quality validation, AI rewrite loops, human review User Tasks, and final export. OpenAI GPT-4o is used for language reasoning inside controlled agent steps, while deterministic validator logic checks quality before approval. The result is a predictable business process rather than a one-off chatbot interaction.

## How It Works

- A teacher submits raw lesson notes, subject, difficulty level, and desired question count.
- The **Topic Parser Agent** extracts topics and learning objectives from the lesson text.
- A BPMN gateway checks whether topics are clear enough to continue.
- If topics are unclear, UiPath creates a human clarification User Task.
- The **Quiz Generator Agent** creates multiple-choice questions, answer options, correct answers, explanations, topic tags, and difficulty tags.
- The **Quality Validator Agent** runs coded checks for coverage, clarity, answer-option validity, explanation completeness, and difficulty balance.
- A BPMN gateway checks whether the validator score meets the quality threshold.
- If the score is below 70, the **Rewrite Agent** improves weak questions using validator feedback.
- The rewrite loop runs up to two times before human escalation.
- A UiPath User Task routes the quiz pack to a human reviewer for approval, edits, or rejection.
- If rejected, the process loops back to quiz generation with reviewer notes.
- If approved, the export task generates structured JSON and Markdown quiz packs.

## UiPath Components Used

- [x] UiPath Maestro BPMN process
- [x] BPMN Start Event and End Event
- [x] BPMN Service Tasks
- [x] BPMN Exclusive Gateways
- [x] Agent Builder: Topic Parser Agent
- [x] Agent Builder: Quiz Generator Agent
- [x] Agent Builder: Rewrite Agent
- [x] Coded validator agent / coded workflow logic
- [x] UiPath API Workflows for OpenAI requests
- [x] UiPath User Task for topic clarification
- [x] UiPath User Task for human quiz review
- [x] Retry loop for weak quiz output
- [x] Export and delivery task

## External Tools Used

- OpenAI GPT-4o for topic parsing, quiz generation, and rewrite reasoning.
- Python Flask for local prototype backend API.
- Vanilla HTML, CSS, and JavaScript for the teacher dashboard.
- GitHub for source control and public project delivery.
- Codex coding agent for implementation assistance and documentation support.

## GitHub Repository Note

The GitHub repository includes:

- Web dashboard prototype
- Flask backend API
- Prompt files for AI agents
- UiPath Maestro BPMN implementation notes
- Agent Builder guide
- API Workflow guide
- Sample input and output
- Submission checklist
- Coding-agent contribution log

## Coding Agent Usage Note

Codex was used as a coding assistant to help generate repository structure, backend API code, web dashboard files, prompt contracts, UiPath documentation, and submission materials. The repository includes `CODING_AGENT_LOG.md` with timestamped evidence of the coding-agent contribution for the UiPath AgentHack bonus criteria.

## Why It Matters

EduFlow AssessmentOps reduces teacher workload, improves assessment quality, and adds governance to AI-generated academic content. By combining UiPath Maestro BPMN, Agent Builder agents, coded validation, and human approval, the system turns an unstructured manual task into a reliable educational operations workflow.
