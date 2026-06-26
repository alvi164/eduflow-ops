const state = {
  config: null,
  packs: [],
  selectedId: null,
  busy: false
};

const elements = {
  status: document.querySelector("#server-status"),
  form: document.querySelector("#generate-form"),
  generateButton: document.querySelector("#generate-button"),
  refreshButton: document.querySelector("#refresh-packs"),
  packCount: document.querySelector("#pack-count"),
  packList: document.querySelector("#pack-list"),
  detailPanel: document.querySelector("#detail-panel"),
  packTemplate: document.querySelector("#pack-button-template")
};

elements.form.addEventListener("submit", handleGenerate);
elements.refreshButton.addEventListener("click", loadPacks);

await init();

async function init() {
  await Promise.all([loadHealth(), loadPacks()]);
  render();
}

async function loadHealth() {
  try {
    state.config = await requestJson("/api/health");
    elements.status.textContent = state.config.openaiConfigured
      ? `OpenAI ready: ${state.config.model}`
      : "Demo mode: add OPENAI_API_KEY in .env";
    elements.status.className = `server-status ${state.config.openaiConfigured ? "live" : "demo"}`;
  } catch (error) {
    elements.status.textContent = "Server offline";
    elements.status.className = "server-status";
    showToast(error.message);
  }
}

async function loadPacks() {
  try {
    const data = await requestJson("/api/packs");
    state.packs = data.packs || [];
    if (!state.selectedId && state.packs[0]) {
      state.selectedId = state.packs[0].id;
    }
    if (state.selectedId && !state.packs.some((pack) => pack.id === state.selectedId)) {
      state.selectedId = state.packs[0]?.id || null;
    }
    render();
  } catch (error) {
    showToast(error.message);
  }
}

async function handleGenerate(event) {
  event.preventDefault();
  const formData = new FormData(elements.form);
  const payload = {
    subject: formData.get("subject"),
    grade: formData.get("grade"),
    questionCount: Number(formData.get("questionCount")),
    difficultyMix: {
      easy: Number(formData.get("easy")),
      medium: Number(formData.get("medium")),
      hard: Number(formData.get("hard"))
    },
    sourceText: formData.get("sourceText")
  };

  setBusy(true);
  try {
    const data = await requestJson("/api/generate", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.packs.unshift(data.pack);
    state.selectedId = data.pack.id;
    showToast("Assessment pack generated");
    render();
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy(false);
  }
}

function render() {
  renderPackList();
  renderDetail();
}

function renderPackList() {
  elements.packCount.textContent = String(state.packs.length);
  elements.packList.replaceChildren();

  for (const pack of state.packs) {
    const node = elements.packTemplate.content.cloneNode(true);
    const button = node.querySelector(".pack-button");
    button.dataset.id = pack.id;
    button.classList.toggle("active", pack.id === state.selectedId);
    node.querySelector(".pack-title").textContent = pack.title || "Untitled pack";
    node.querySelector(".pack-meta").textContent = `${pack.subject} - ${pack.grade} - ${pack.items?.length || 0} items`;
    button.addEventListener("click", () => {
      state.selectedId = pack.id;
      render();
    });
    elements.packList.append(node);
  }
}

function renderDetail() {
  const pack = selectedPack();
  if (!pack) {
    elements.detailPanel.innerHTML = `
      <div class="empty-state">
        <img src="/logo.svg" alt="" width="72" height="72">
        <h2>No pack selected</h2>
        <p>Generate a pack or choose one from the list.</p>
      </div>
    `;
    return;
  }

  elements.detailPanel.innerHTML = `
    <article class="pack-detail">
      <div class="detail-top">
        <div class="detail-title">
          <input id="pack-title" value="${escapeAttribute(pack.title)}" aria-label="Pack title">
          <div class="meta-row">
            <span class="tag blue">${escapeHtml(pack.subject)}</span>
            <span class="tag">${escapeHtml(pack.grade)}</span>
            <span class="tag ${pack.generatedBy === "openai" ? "green" : "amber"}">${escapeHtml(pack.generatedBy || "unknown")}</span>
            <span class="tag">Score ${Number(pack.qualityScore || 0).toFixed(0)}</span>
          </div>
        </div>
        <div class="detail-actions">
          <button type="button" class="secondary-button" data-action="save">Save</button>
          <button type="button" class="secondary-button" data-action="markdown">Markdown</button>
          <button type="button" class="secondary-button" data-action="json">JSON</button>
          <button type="button" class="danger-button" data-action="delete">Delete</button>
        </div>
      </div>

      <div class="workflow">
        ${workflowSteps(pack).map((step) => `
          <div class="workflow-step ${step.done ? "done" : ""}">
            <strong>${step.label}</strong>
            <span>${step.note}</span>
          </div>
        `).join("")}
      </div>

      <div class="summary-grid">
        <section class="summary-panel">
          <h3>Topics</h3>
          <div class="chips">
            ${(pack.topics || []).map((topic) => `<span class="chip">${escapeHtml(topic)}</span>`).join("")}
          </div>
        </section>
        <section class="summary-panel">
          <h3>Outcomes</h3>
          <ol class="outcomes">
            ${(pack.learningOutcomes || []).map((outcome) => `<li>${escapeHtml(outcome)}</li>`).join("")}
          </ol>
        </section>
      </div>

      <label>
        Audit notes
        <textarea id="audit-notes" rows="3">${escapeHtml(pack.auditNotes || "")}</textarea>
      </label>

      <div class="items-heading">
        <h3>Review Items</h3>
        <button type="button" class="secondary-button" data-action="add-item">Add Item</button>
      </div>
      <div class="item-list">
        ${(pack.items || []).map((item, index) => renderItem(item, index)).join("")}
      </div>
    </article>
  `;

  elements.detailPanel.querySelector("[data-action='save']").addEventListener("click", saveSelectedPack);
  elements.detailPanel.querySelector("[data-action='markdown']").addEventListener("click", () => downloadMarkdown(pack));
  elements.detailPanel.querySelector("[data-action='json']").addEventListener("click", () => downloadJson(pack));
  elements.detailPanel.querySelector("[data-action='delete']").addEventListener("click", deleteSelectedPack);
  elements.detailPanel.querySelector("[data-action='add-item']").addEventListener("click", addItem);

  for (const button of elements.detailPanel.querySelectorAll("[data-remove-item]")) {
    button.addEventListener("click", () => removeItem(button.dataset.removeItem));
  }
}

function renderItem(item, index) {
  const options = [...(item.options || [])];
  while (options.length < 4) {
    options.push("");
  }

  return `
    <section class="item-card ${item.approved ? "approved" : ""}" data-item-id="${item.id}">
      <div class="item-head">
        <div class="status-row">
          <span class="tag">#${index + 1}</span>
          <span class="tag blue">${escapeHtml(item.type || "multiple_choice")}</span>
          <span class="tag">${escapeHtml(item.difficulty || "medium")}</span>
        </div>
        <div class="item-tools">
          <button type="button" class="icon-button" title="Remove item" aria-label="Remove item" data-remove-item="${item.id}">x</button>
        </div>
      </div>
      <div class="mini-grid">
        <label>
          Type
          <select data-field="type">
            ${option("multiple_choice", item.type)}
            ${option("true_false", item.type)}
            ${option("short_answer", item.type)}
          </select>
        </label>
        <label>
          Difficulty
          <select data-field="difficulty">
            ${option("easy", item.difficulty)}
            ${option("medium", item.difficulty)}
            ${option("hard", item.difficulty)}
          </select>
        </label>
        <label>
          Flag
          <input data-field="flag" value="${escapeAttribute(item.flag || "")}">
        </label>
      </div>
      <label>
        Question
        <textarea data-field="question" rows="2">${escapeHtml(item.question || "")}</textarea>
      </label>
      <div class="options-grid">
        ${options.map((value, optionIndex) => `
          <label>
            Option ${optionIndex + 1}
            <input data-option-index="${optionIndex}" value="${escapeAttribute(value)}">
          </label>
        `).join("")}
      </div>
      <label>
        Answer
        <input data-field="answer" value="${escapeAttribute(item.answer || "")}">
      </label>
      <label>
        Explanation
        <textarea data-field="explanation" rows="2">${escapeHtml(item.explanation || "")}</textarea>
      </label>
      <div class="review-row">
        <label class="check-label">
          <input type="checkbox" data-field="approved" ${item.approved ? "checked" : ""}>
          Approved
        </label>
      </div>
    </section>
  `;
}

async function saveSelectedPack() {
  const pack = selectedPack();
  if (!pack) {
    return;
  }

  const next = collectPackFromDom(pack);
  setBusy(true);
  try {
    const data = await requestJson(`/api/packs/${pack.id}`, {
      method: "PATCH",
      body: JSON.stringify(next)
    });
    replacePack(data.pack);
    showToast("Pack saved");
    render();
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy(false);
  }
}

async function deleteSelectedPack() {
  const pack = selectedPack();
  if (!pack) {
    return;
  }

  const confirmed = window.confirm(`Delete "${pack.title}"?`);
  if (!confirmed) {
    return;
  }

  setBusy(true);
  try {
    await requestJson(`/api/packs/${pack.id}`, { method: "DELETE" });
    state.packs = state.packs.filter((item) => item.id !== pack.id);
    state.selectedId = state.packs[0]?.id || null;
    showToast("Pack deleted");
    render();
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy(false);
  }
}

function collectPackFromDom(pack) {
  const title = elements.detailPanel.querySelector("#pack-title")?.value.trim() || pack.title;
  const auditNotes = elements.detailPanel.querySelector("#audit-notes")?.value.trim() || "";
  const items = [...elements.detailPanel.querySelectorAll(".item-card")].map((card) => {
    const current = pack.items.find((item) => item.id === card.dataset.itemId) || {};
    const options = [...card.querySelectorAll("[data-option-index]")]
      .map((input) => input.value.trim())
      .filter(Boolean);

    return {
      ...current,
      id: current.id || crypto.randomUUID(),
      type: card.querySelector("[data-field='type']").value,
      difficulty: card.querySelector("[data-field='difficulty']").value,
      flag: card.querySelector("[data-field='flag']").value.trim(),
      question: card.querySelector("[data-field='question']").value.trim(),
      options,
      answer: card.querySelector("[data-field='answer']").value.trim(),
      explanation: card.querySelector("[data-field='explanation']").value.trim(),
      approved: card.querySelector("[data-field='approved']").checked
    };
  });

  return {
    title,
    auditNotes,
    items,
    status: items.length > 0 && items.every((item) => item.approved) ? "approved" : "in_review"
  };
}

function addItem() {
  const pack = selectedPack();
  if (!pack) {
    return;
  }

  pack.items.push({
    id: crypto.randomUUID(),
    type: "multiple_choice",
    difficulty: "medium",
    question: "",
    options: ["", "", "", ""],
    answer: "",
    explanation: "",
    approved: false,
    flag: ""
  });
  renderDetail();
}

function removeItem(itemId) {
  const pack = selectedPack();
  if (!pack) {
    return;
  }
  pack.items = pack.items.filter((item) => item.id !== itemId);
  renderDetail();
}

function workflowSteps(pack) {
  const itemCount = pack.items?.length || 0;
  const approved = pack.items?.filter((item) => item.approved).length || 0;
  return [
    { label: "Intake", note: pack.sourceText ? "Material captured" : "Waiting", done: Boolean(pack.sourceText) },
    { label: "Generate", note: `${itemCount} items drafted`, done: itemCount > 0 },
    { label: "Review", note: `${approved}/${itemCount} approved`, done: itemCount > 0 && approved === itemCount },
    { label: "Export", note: pack.status === "approved" ? "Ready" : "Pending approval", done: pack.status === "approved" }
  ];
}

function selectedPack() {
  return state.packs.find((pack) => pack.id === state.selectedId) || null;
}

function replacePack(pack) {
  state.packs = state.packs.map((item) => item.id === pack.id ? pack : item);
}

function setBusy(isBusy) {
  state.busy = isBusy;
  document.body.classList.toggle("is-busy", isBusy);
  elements.generateButton.textContent = isBusy ? "Working" : "Generate Pack";
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  if (response.status === 204) {
    return {};
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.detail || `Request failed with ${response.status}`);
  }
  return data;
}

function downloadMarkdown(pack) {
  downloadFile(`${slug(pack.title)}.md`, "text/markdown", toMarkdown(pack));
}

function downloadJson(pack) {
  downloadFile(`${slug(pack.title)}.json`, "application/json", JSON.stringify(pack, null, 2));
}

function downloadFile(filename, type, contents) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function toMarkdown(pack) {
  const lines = [
    `# ${pack.title}`,
    "",
    `Subject: ${pack.subject}`,
    `Grade: ${pack.grade}`,
    `Status: ${pack.status}`,
    "",
    "## Topics",
    ...(pack.topics || []).map((topic) => `- ${topic}`),
    "",
    "## Learning Outcomes",
    ...(pack.learningOutcomes || []).map((outcome) => `- ${outcome}`),
    "",
    "## Questions"
  ];

  for (const [index, item] of (pack.items || []).entries()) {
    lines.push(
      "",
      `### ${index + 1}. ${item.question}`,
      "",
      `Difficulty: ${item.difficulty}`,
      `Type: ${item.type}`,
      ""
    );
    for (const optionText of item.options || []) {
      lines.push(`- ${optionText}`);
    }
    lines.push("", `Answer: ${item.answer}`, "", `Explanation: ${item.explanation}`);
  }

  return `${lines.join("\n")}\n`;
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), 3600);
}

function option(value, current) {
  const selected = value === current ? " selected" : "";
  return `<option value="${value}"${selected}>${value}</option>`;
}

function slug(value) {
  return String(value || "assessment-pack")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80) || "assessment-pack";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll('"', "&quot;");
}
