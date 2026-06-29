const API_BASE_URL = "http://127.0.0.1:5000";
const MAX_REWRITE_ATTEMPTS = 2;

const stageOrder = ["intake", "topic", "quiz", "validation", "review", "export"];

const state = {
  activeView: "intake",
  stages: Object.fromEntries(stageOrder.map((stage) => [stage, "pending"])),
  content: "",
  subject: "Physics",
  difficulty: "mixed",
  questionCount: 10,
  topics: [],
  objectives: [],
  questions: [],
  rejectedQuestionIds: new Set(),
  validator: {
    passed: false,
    score: 0,
    feedback: []
  },
  exportPayload: {
    json: "",
    markdown: ""
  },
  history: []
};

const elements = {
  apiStatus: document.querySelector("#api-status"),
  navItems: [...document.querySelectorAll("[data-view-target]")],
  views: [...document.querySelectorAll(".view")],
  intakeForm: document.querySelector("#intake-form"),
  contentInput: document.querySelector("#lesson-content"),
  contentCount: document.querySelector("#content-count"),
  generateButton: document.querySelector("#generate-button"),
  pipelineList: document.querySelector("#pipeline-list"),
  questionGrid: document.querySelector("#question-grid"),
  questionTemplate: document.querySelector("#question-card-template"),
  qualityScore: document.querySelector("#quality-score"),
  validatorFeedback: document.querySelector("#validator-feedback"),
  approveAllButton: document.querySelector("#approve-all-button"),
  statTotal: document.querySelector("#stat-total"),
  statDifficulty: document.querySelector("#stat-difficulty"),
  statCoverage: document.querySelector("#stat-coverage"),
  exportPreview: document.querySelector("#export-preview"),
  downloadJsonButton: document.querySelector("#download-json-button"),
  downloadMarkdownButton: document.querySelector("#download-markdown-button"),
  copyExportButton: document.querySelector("#copy-export-button"),
  historyList: document.querySelector("#history-list")
};

const sampleContent = `Newton's laws describe how forces affect the motion of objects. The first law explains inertia: objects at rest remain at rest, and moving objects keep moving unless acted on by an unbalanced force. The second law states that force equals mass multiplied by acceleration, so a larger force or smaller mass creates greater acceleration. The third law explains that every action force has an equal and opposite reaction force. These laws help students analyze friction, balanced forces, unbalanced forces, motion, acceleration, and everyday examples like pushing a cart or swimming.`;

bootstrap();

function bootstrap() {
  elements.contentInput.value = sampleContent;
  updateCharacterCount();
  bindEvents();
  renderPipeline();
  renderQuestions();
  renderExport();
  renderHistory();
  checkBackendHealth();
}

function bindEvents() {
  elements.navItems.forEach((button) => {
    button.addEventListener("click", () => showView(button.dataset.viewTarget));
  });

  elements.contentInput.addEventListener("input", updateCharacterCount);
  elements.intakeForm.addEventListener("submit", handleGenerateQuiz);
  elements.approveAllButton.addEventListener("click", approveAllQuestions);
  elements.downloadJsonButton.addEventListener("click", () => downloadFile("eduflow-quiz-pack.json", state.exportPayload.json, "application/json"));
  elements.downloadMarkdownButton.addEventListener("click", () => downloadFile("eduflow-quiz-pack.md", state.exportPayload.markdown, "text/markdown"));
  elements.copyExportButton.addEventListener("click", copyExportToClipboard);
}

async function checkBackendHealth() {
  try {
    const health = await requestJson("/api/health");
    elements.apiStatus.textContent = health.openai_configured
      ? `Backend ready: ${health.model}`
      : "Backend ready: local fallback";
    elements.apiStatus.classList.add("online");
  } catch (error) {
    elements.apiStatus.textContent = "Backend offline";
    elements.apiStatus.classList.remove("online");
    showToast("Start backend/server.py before generating a live quiz.");
  }
}

async function handleGenerateQuiz(event) {
  event.preventDefault();

  const formData = new FormData(elements.intakeForm);
  const content = String(formData.get("content") || "").trim();
  const subject = String(formData.get("subject") || "General").trim();
  const difficulty = String(formData.get("difficulty") || "mixed").trim();
  const count = Number(formData.get("count") || 10);

  if (content.length < 100) {
    showToast("Lesson notes must be at least 100 characters.");
    elements.contentInput.focus();
    return;
  }

  state.content = content;
  state.subject = subject;
  state.difficulty = difficulty;
  state.questionCount = clamp(count, 1, 25);
  state.rejectedQuestionIds = new Set();
  state.exportPayload = { json: "", markdown: "" };
  resetStages();
  setBusy(true);
  showView("pipeline");

  try {
    setStage("intake", "processing");
    await wait(350);
    setStage("intake", "passed");

    setStage("topic", "processing");
    const parsed = await requestJson("/api/parse-topics", {
      content,
      subject
    });
    state.topics = parsed.topics || [];
    state.objectives = parsed.objectives || [];
    if (parsed.clarification_needed || Number(parsed.confidence || 0) < 50) {
      setStage("topic", "waiting-for-human");
      showToast(parsed.clarification_question || "Topic clarification is needed before continuing.");
      return;
    }
    setStage("topic", "passed");

    setStage("quiz", "processing");
    const generated = await requestJson("/api/generate-quiz", {
      subject,
      topics: state.topics,
      objectives: state.objectives,
      difficulty,
      count: state.questionCount
    });
    state.questions = generated.questions || [];
    setStage("quiz", "passed");

    const validation = await validateWithRewriteLoop();
    setStage("validation", validation.passed ? "passed" : "failed");

    setStage("review", "waiting-for-human");
    showView("review");
    renderQuestions();
    renderExport();
  } catch (error) {
    failCurrentProcessingStage();
    showToast(error.message);
  } finally {
    setBusy(false);
  }
}

function applyValidation(validation) {
  state.validator = {
    passed: Boolean(validation.passed),
    score: Number(validation.score || 0),
    feedback: Array.isArray(validation.feedback) ? validation.feedback : []
  };
}

async function validateWithRewriteLoop() {
  let validation = null;

  for (let attempt = 0; attempt <= MAX_REWRITE_ATTEMPTS; attempt += 1) {
    setStage("validation", "processing");
    validation = await requestJson("/api/validate-quiz", {
      questions: state.questions
    });
    applyValidation(validation);

    if (validation.passed || attempt === MAX_REWRITE_ATTEMPTS) {
      break;
    }

    showToast(`Quality score ${validation.score}%. Rewrite attempt ${attempt + 1} started.`);
    setStage("quiz", "processing");
    const rewritten = await requestJson("/api/rewrite-quiz", {
      questions: state.questions,
      feedback: validation.feedback,
      topics: state.topics
    });
    state.questions = rewritten.questions || state.questions;
    setStage("quiz", "passed");
  }

  if (!validation.passed) {
    showToast("Validator still found issues after rewrite attempts. Human review is required.");
  }

  return validation;
}

async function approveAllQuestions() {
  if (!state.questions.length) {
    showToast("Generate a quiz before approving.");
    return;
  }

  state.rejectedQuestionIds = new Set();
  setStage("review", "passed");
  await createExport();
  setStage("export", "passed");
  showView("export");
  renderQuestions();
  renderExport();
  addHistoryItem("approved");
  showToast("Quiz approved and export prepared.");
}

function rejectQuestion(questionId) {
  state.rejectedQuestionIds.add(questionId);
  setStage("review", "waiting-for-human");
  renderQuestions();
  showToast("Question marked for reviewer rejection.");
}

function editQuestion(questionId) {
  const question = state.questions.find((item) => item.id === questionId);
  if (!question) {
    return;
  }

  const nextText = window.prompt("Edit question text:", question.question);
  if (nextText === null) {
    return;
  }

  question.question = nextText.trim() || question.question;
  renderQuestions();
  showToast("Question edited in the review screen.");
}

async function createExport() {
  const approvedQuestions = state.questions.filter((item) => !state.rejectedQuestionIds.has(item.id));
  const metadata = {
    subject: state.subject,
    difficulty: state.difficulty,
    quality_score: state.validator.score,
    topics: state.topics,
    objectives: state.objectives,
    approved_at: new Date().toISOString()
  };

  try {
    state.exportPayload = await requestJson("/api/export", {
      questions: approvedQuestions,
      metadata
    });
  } catch (error) {
    const fallback = fallbackExport(approvedQuestions, metadata);
    state.exportPayload = fallback;
    showToast(`Backend export failed, using browser export. ${error.message}`);
  }
}

function renderPipeline() {
  stageOrder.forEach((stage) => {
    const item = elements.pipelineList.querySelector(`[data-stage="${stage}"]`);
    if (!item) {
      return;
    }
    const status = state.stages[stage];
    item.className = `pipeline-step ${status}`;
    item.querySelector("small").textContent = status;
  });
}

function renderQuestions() {
  elements.questionGrid.replaceChildren();
  updateQualityBadge();
  renderValidatorFeedback();

  if (!state.questions.length) {
    elements.questionGrid.innerHTML = `<p class="empty-state">Generated quiz questions will appear here.</p>`;
    return;
  }

  state.questions.forEach((question) => {
    const node = elements.questionTemplate.content.cloneNode(true);
    const card = node.querySelector(".question-card");
    const difficultyBadge = node.querySelector(".difficulty-badge");
    const topicTag = node.querySelector(".topic-tag");
    const questionText = node.querySelector(".question-text");
    const optionList = node.querySelector(".option-list");
    const answerTag = node.querySelector(".answer-tag");
    const explanationText = node.querySelector(".explanation-text");
    const editButton = node.querySelector(".edit-question");
    const rejectButton = node.querySelector(".reject-question");

    card.classList.toggle("rejected", state.rejectedQuestionIds.has(question.id));
    difficultyBadge.textContent = question.difficulty || "medium";
    difficultyBadge.classList.add(question.difficulty || "medium");
    topicTag.textContent = question.topic || "General";
    questionText.textContent = question.question || "Untitled question";

    (question.options || []).forEach((option) => {
      const optionItem = document.createElement("li");
      optionItem.textContent = option;
      optionList.append(optionItem);
    });

    answerTag.textContent = `Correct answer: ${question.answer || "Not set"}`;
    explanationText.textContent = question.explanation || "No explanation provided.";
    editButton.addEventListener("click", () => editQuestion(question.id));
    rejectButton.addEventListener("click", () => rejectQuestion(question.id));

    elements.questionGrid.append(node);
  });
}

function renderValidatorFeedback() {
  if (!state.validator.feedback.length) {
    elements.validatorFeedback.textContent = "Validator feedback will appear here.";
    return;
  }

  elements.validatorFeedback.innerHTML = state.validator.feedback
    .map((item) => `<p>${escapeHtml(item)}</p>`)
    .join("");
}

function updateQualityBadge() {
  const score = state.validator.score || 0;
  elements.qualityScore.textContent = `${score}% quality`;
  elements.qualityScore.className = "quality-badge";
  if (score >= 80) {
    elements.qualityScore.classList.add("good");
  } else if (score >= 70) {
    elements.qualityScore.classList.add("warn");
  } else if (score > 0) {
    elements.qualityScore.classList.add("bad");
  }
}

function renderExport() {
  const approvedQuestions = state.questions.filter((item) => !state.rejectedQuestionIds.has(item.id));
  const breakdown = countBy(approvedQuestions, "difficulty");
  const topics = new Set(approvedQuestions.map((item) => item.topic).filter(Boolean));

  elements.statTotal.textContent = String(approvedQuestions.length);
  elements.statDifficulty.textContent = `${breakdown.easy || 0} / ${breakdown.medium || 0} / ${breakdown.hard || 0}`;
  elements.statCoverage.textContent = approvedQuestions.length ? `${Math.min(100, topics.size * 20)}%` : "0%";
  elements.exportPreview.value = state.exportPayload.markdown || state.exportPayload.json || "";
}

function renderHistory() {
  elements.historyList.replaceChildren();

  if (!state.history.length) {
    elements.historyList.innerHTML = `<p class="empty-state">Generated quiz packs will appear here during this browser session.</p>`;
    return;
  }

  state.history.forEach((item) => {
    const article = document.createElement("article");
    article.className = "history-item";
    article.innerHTML = `
      <strong>${escapeHtml(item.subject)} quiz pack</strong>
      <span>${escapeHtml(item.date)} - ${item.count} questions - ${escapeHtml(item.status)}</span>
    `;
    elements.historyList.append(article);
  });
}

function addHistoryItem(status) {
  state.history.unshift({
    subject: state.subject,
    date: new Date().toLocaleString(),
    count: state.questions.filter((item) => !state.rejectedQuestionIds.has(item.id)).length,
    status
  });
  renderHistory();
}

function showView(viewName) {
  state.activeView = viewName;
  elements.views.forEach((view) => {
    view.classList.toggle("active", view.id === `view-${viewName}`);
  });
  elements.navItems.forEach((item) => {
    item.classList.toggle("active", item.dataset.viewTarget === viewName);
  });
}

function resetStages() {
  state.stages = Object.fromEntries(stageOrder.map((stage) => [stage, "pending"]));
  renderPipeline();
}

function setStage(stage, status) {
  state.stages[stage] = status;
  renderPipeline();
}

function failCurrentProcessingStage() {
  const current = stageOrder.find((stage) => state.stages[stage] === "processing");
  if (current) {
    setStage(current, "failed");
  }
}

function updateCharacterCount() {
  elements.contentCount.textContent = String(elements.contentInput.value.trim().length);
}

function setBusy(isBusy) {
  document.body.classList.toggle("is-busy", isBusy);
  elements.generateButton.textContent = isBusy ? "Generating..." : "Generate Quiz";
}

async function requestJson(path, payload) {
  const options = payload
    ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }
    : {};

  const response = await fetch(`${API_BASE_URL}${path}`, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.detail || `Request failed with status ${response.status}`);
  }

  return data;
}

function fallbackExport(questions, metadata) {
  const payload = {
    metadata,
    questions,
    summary: {
      total_questions: questions.length,
      difficulty_breakdown: countBy(questions, "difficulty"),
      topics: [...new Set(questions.map((item) => item.topic).filter(Boolean))]
    }
  };

  return {
    json: JSON.stringify(payload, null, 2),
    markdown: toMarkdown(payload)
  };
}

function toMarkdown(payload) {
  const lines = [
    "# EduFlow Quiz Pack",
    "",
    `Subject: ${payload.metadata.subject}`,
    `Difficulty: ${payload.metadata.difficulty}`,
    `Quality Score: ${payload.metadata.quality_score}`,
    "",
    "## Questions"
  ];

  payload.questions.forEach((question, index) => {
    lines.push("", `### ${index + 1}. ${question.question}`, "");
    lines.push(`Topic: ${question.topic}`);
    lines.push(`Difficulty: ${question.difficulty}`, "");
    (question.options || []).forEach((option) => lines.push(`- ${option}`));
    lines.push("", `Correct Answer: ${question.answer}`);
    lines.push(`Explanation: ${question.explanation}`);
  });

  return `${lines.join("\n")}\n`;
}

function downloadFile(filename, content, type) {
  if (!content) {
    showToast("Approve the quiz before exporting.");
    return;
  }

  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function copyExportToClipboard() {
  const content = state.exportPayload.markdown || state.exportPayload.json;
  if (!content) {
    showToast("Approve the quiz before copying export content.");
    return;
  }

  try {
    await navigator.clipboard.writeText(content);
    showToast("Export copied to clipboard.");
  } catch (error) {
    elements.exportPreview.select();
    document.execCommand("copy");
    showToast("Export copied using fallback selection.");
  }
}

function countBy(items, key) {
  return items.reduce((counts, item) => {
    const value = String(item[key] || "unknown").toLowerCase();
    counts[value] = (counts[value] || 0) + 1;
    return counts;
  }, {});
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), 3600);
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return min;
  }
  return Math.max(min, Math.min(max, number));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

