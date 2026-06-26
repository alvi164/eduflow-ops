import * as THREE from "/vendor/three.module.js";

const state = {
  config: null,
  lessons: [],
  selectedId: null,
  activeVisualId: null,
  busy: false,
  playing: true,
  speed: 1
};

const elements = {
  status: document.querySelector("#server-status"),
  form: document.querySelector("#explain-form"),
  explainButton: document.querySelector("#explain-button"),
  refreshButton: document.querySelector("#refresh-lessons"),
  lessonCount: document.querySelector("#lesson-count"),
  lessonList: document.querySelector("#lesson-list"),
  stage: document.querySelector("#stage"),
  explainPanel: document.querySelector("#explain-panel"),
  lessonTemplate: document.querySelector("#lesson-button-template")
};

let engine = null;

elements.form.addEventListener("submit", handleExplain);
elements.refreshButton.addEventListener("click", loadLessons);

await init();

async function init() {
  await Promise.all([loadHealth(), loadLessons()]);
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

async function loadLessons() {
  try {
    const data = await requestJson("/api/lessons");
    state.lessons = data.lessons || [];
    if (!state.selectedId && state.lessons[0]) {
      state.selectedId = state.lessons[0].id;
    }
    if (state.selectedId && !state.lessons.some((lesson) => lesson.id === state.selectedId)) {
      state.selectedId = state.lessons[0]?.id || null;
    }
    const lesson = selectedLesson();
    state.activeVisualId = lesson?.activeVisualId || lesson?.visuals?.[0]?.id || null;
    render();
  } catch (error) {
    showToast(error.message);
  }
}

async function handleExplain(event) {
  event.preventDefault();
  const formData = new FormData(elements.form);
  const payload = {
    topic: formData.get("topic"),
    level: formData.get("level"),
    goal: formData.get("goal"),
    context: formData.get("context")
  };

  setBusy(true);
  try {
    const data = await requestJson("/api/explain", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.lessons.unshift(data.lesson);
    state.selectedId = data.lesson.id;
    state.activeVisualId = data.lesson.activeVisualId || data.lesson.visuals[0]?.id;
    showToast("Visual lesson generated");
    render();
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy(false);
  }
}

function render() {
  renderLessonList();
  renderStage();
  renderExplainPanel();
}

function renderLessonList() {
  elements.lessonCount.textContent = String(state.lessons.length);
  elements.lessonList.replaceChildren();

  for (const lesson of state.lessons) {
    const node = elements.lessonTemplate.content.cloneNode(true);
    const button = node.querySelector(".lesson-button");
    button.dataset.id = lesson.id;
    button.classList.toggle("active", lesson.id === state.selectedId);
    node.querySelector(".lesson-title").textContent = lesson.title || "Untitled lesson";
    node.querySelector(".lesson-meta").textContent = `${lesson.topic} - ${lesson.level} - ${lesson.visuals?.length || 0} scenes`;
    button.addEventListener("click", () => {
      state.selectedId = lesson.id;
      state.activeVisualId = lesson.activeVisualId || lesson.visuals?.[0]?.id || null;
      render();
    });
    elements.lessonList.append(node);
  }
}

function renderStage() {
  const lesson = selectedLesson();
  if (!lesson) {
    destroyEngine();
    elements.stage.innerHTML = `
      <div class="scene-empty">
        <img src="/logo.svg" alt="" width="76" height="76">
        <h2>No visual lesson selected</h2>
        <p>Generate a topic to start a live 3D explanation.</p>
      </div>
    `;
    return;
  }

  const visual = activeVisual(lesson);
  elements.stage.innerHTML = `
    <div class="scene-canvas-wrap" id="scene-canvas-wrap"></div>
    <div class="scene-topbar">
      <div class="scene-title">
        <h2>${escapeHtml(lesson.title)}</h2>
        <p>${escapeHtml(visual.title)} - ${escapeHtml(visual.focus)}</p>
      </div>
      <div class="scene-actions">
        <button type="button" class="secondary-button" data-action="play">${state.playing ? "Pause" : "Play"}</button>
        <button type="button" class="secondary-button" data-action="export">Export JSON</button>
        <button type="button" class="danger-button" data-action="delete">Delete</button>
      </div>
    </div>
    <div class="scene-hud">
      ${(visual.labels || []).map((label) => `<div class="hud-item">${escapeHtml(label)}</div>`).join("")}
    </div>
    <div class="scene-bottom">
      <div class="scene-tabs">
        ${(lesson.visuals || []).map((item) => `
          <button type="button" class="scene-tab ${item.id === visual.id ? "active" : ""}" data-visual-id="${item.id}">
            ${escapeHtml(item.title)}
          </button>
        `).join("")}
      </div>
      <div class="narration">
        <p>${escapeHtml(visual.narration)}</p>
        <label class="scene-range">
          Speed
          <input type="range" min="0.2" max="2.5" step="0.1" value="${state.speed}" id="speed-control">
        </label>
      </div>
    </div>
  `;

  elements.stage.querySelector("[data-action='play']").addEventListener("click", () => {
    state.playing = !state.playing;
    renderStage();
  });
  elements.stage.querySelector("[data-action='export']").addEventListener("click", () => downloadJson(lesson));
  elements.stage.querySelector("[data-action='delete']").addEventListener("click", deleteSelectedLesson);
  elements.stage.querySelector("#speed-control").addEventListener("input", (event) => {
    state.speed = Number(event.target.value);
    engine?.setSpeed(state.speed);
  });

  for (const button of elements.stage.querySelectorAll("[data-visual-id]")) {
    button.addEventListener("click", async () => {
      state.activeVisualId = button.dataset.visualId;
      await saveActiveVisual(lesson, state.activeVisualId);
      render();
    });
  }

  requestAnimationFrame(() => {
    const wrap = document.querySelector("#scene-canvas-wrap");
    if (!wrap) {
      return;
    }
    destroyEngine();
    engine = new VisualEngine(wrap);
    engine.load(visual);
    engine.setPlaying(state.playing);
    engine.setSpeed(state.speed);
  });
}

function renderExplainPanel() {
  const lesson = selectedLesson();
  if (!lesson) {
    elements.explainPanel.innerHTML = `
      <section class="panel-section">
        <h2>Explanation</h2>
        <p class="muted">The selected lesson summary appears here.</p>
      </section>
    `;
    return;
  }

  elements.explainPanel.innerHTML = `
    <section class="panel-section summary-block">
      <h2>${escapeHtml(lesson.topic)}</h2>
      <div class="tag-row">
        <span class="tag blue">${escapeHtml(lesson.level)}</span>
        <span class="tag ${lesson.generatedBy === "openai" ? "green" : "amber"}">${escapeHtml(lesson.generatedBy || "unknown")}</span>
        <span class="tag">${escapeHtml(lesson.model || "model")}</span>
      </div>
      <p>${escapeHtml(lesson.shortExplanation)}</p>
    </section>
    <section class="panel-section summary-block">
      <h3>Key Idea</h3>
      <p>${escapeHtml(lesson.keyIdea)}</p>
    </section>
    <section class="panel-section summary-block">
      <h3>Analogy</h3>
      <p>${escapeHtml(lesson.analogy)}</p>
    </section>
    <section class="panel-section summary-block">
      <h3>Topic Map</h3>
      <div class="topic-stack">
        ${(lesson.topics || []).map((topic) => `
          <div class="topic-item">
            <strong>${escapeHtml(topic.name)}</strong>
            <p>${escapeHtml(topic.simpleExplanation)}</p>
            <p>${escapeHtml(topic.whyItMatters)}</p>
          </div>
        `).join("")}
      </div>
    </section>
    <section class="panel-section summary-block">
      <h3>Misconceptions</h3>
      <div class="topic-stack">
        ${(lesson.misconceptions || []).map((item) => `<div class="topic-item">${escapeHtml(item)}</div>`).join("")}
      </div>
    </section>
    <section class="panel-section summary-block">
      <h3>Checks</h3>
      <div class="check-stack">
        ${(lesson.checks || []).map((item) => `
          <div class="check-item">
            <strong>${escapeHtml(item.question)}</strong>
            <p>${escapeHtml(item.answer)}</p>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

class VisualEngine {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
    this.camera.position.set(0, 3.6, 8);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x101923, 1);
    this.container.append(this.renderer.domElement);
    this.clock = new THREE.Clock();
    this.updaters = [];
    this.playing = true;
    this.speed = 1;
    this.pointer = { down: false, x: 0, y: 0, yaw: 0, pitch: 0.42 };

    this.setupBase();
    this.bind();
    this.resize();
    this.animate();
  }

  setupBase() {
    this.scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x1b2733, 2.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(4, 6, 5);
    this.scene.add(key);

    const grid = new THREE.GridHelper(16, 32, 0x3b5368, 0x223241);
    grid.position.y = -1.45;
    this.scene.add(grid);
  }

  bind() {
    this.resizeHandler = () => this.resize();
    window.addEventListener("resize", this.resizeHandler);
    this.renderer.domElement.addEventListener("pointerdown", (event) => {
      this.pointer.down = true;
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      this.renderer.domElement.setPointerCapture(event.pointerId);
    });
    this.renderer.domElement.addEventListener("pointermove", (event) => {
      if (!this.pointer.down) {
        return;
      }
      const dx = event.clientX - this.pointer.x;
      const dy = event.clientY - this.pointer.y;
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      this.pointer.yaw += dx * 0.006;
      this.pointer.pitch = clamp(this.pointer.pitch + dy * 0.004, -0.4, 1.1);
      this.updateCamera();
    });
    this.renderer.domElement.addEventListener("pointerup", () => {
      this.pointer.down = false;
    });
  }

  load(visual) {
    this.clearDynamic();
    const builders = {
      forces: () => this.buildForces(visual),
      orbit: () => this.buildOrbit(visual),
      wave: () => this.buildWave(visual),
      molecule: () => this.buildMolecule(visual),
      field: () => this.buildField(visual),
      system: () => this.buildSystem(visual)
    };
    (builders[visual.sceneType] || builders.system)();
  }

  setPlaying(value) {
    this.playing = value;
  }

  setSpeed(value) {
    this.speed = value;
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  updateCamera() {
    const radius = 8;
    const x = Math.sin(this.pointer.yaw) * radius;
    const z = Math.cos(this.pointer.yaw) * radius;
    const y = 2.3 + this.pointer.pitch * 3;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(0, 0, 0);
  }

  animate() {
    this.frame = requestAnimationFrame(() => this.animate());
    const delta = this.clock.getDelta();
    const elapsed = this.clock.elapsedTime;
    if (this.playing) {
      for (const update of this.updaters) {
        update(elapsed, delta * this.speed, this.speed);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    window.removeEventListener("resize", this.resizeHandler);
    this.renderer.dispose();
    this.container.replaceChildren();
  }

  clearDynamic() {
    const keep = [];
    for (const child of this.scene.children) {
      if (child.isLight || child.type === "GridHelper") {
        keep.push(child);
      } else {
        disposeObject(child);
      }
    }
    this.scene.children = keep;
    this.updaters = [];
    this.updateCamera();
  }

  buildForces(visual) {
    const group = new THREE.Group();
    const intensity = visual.parameters.intensity;
    const speed = visual.parameters.speed;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(7, 0.08, 3),
      new THREE.MeshStandardMaterial({ color: 0x263746, roughness: 0.7 })
    );
    floor.position.y = -1.08;
    group.add(floor);

    const block = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.2, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xf05a28, metalness: 0.05, roughness: 0.35 })
    );
    block.position.y = -0.35;
    group.add(block);

    const forceArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1.9, 0.2, 0), 2.4, 0xf3c24f, 0.36, 0.22);
    const frictionArrow = new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1.9, -0.72, 0), 1.4, 0x5c8cc5, 0.3, 0.18);
    group.add(forceArrow, frictionArrow, textSprite("Force", -2.0, 0.72, 0), textSprite("Friction", 1.1, -0.32, 0));

    this.scene.add(group);
    this.updaters.push((elapsed) => {
      block.position.x = Math.sin(elapsed * speed) * 1.5 * intensity;
      block.rotation.z = Math.sin(elapsed * speed) * 0.16;
      forceArrow.setLength(1.8 + Math.sin(elapsed * 1.6) * 0.6 + intensity * 0.25, 0.36, 0.22);
    });
  }

  buildOrbit(visual) {
    const group = new THREE.Group();
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 48, 32),
      new THREE.MeshStandardMaterial({ color: 0xf3c24f, emissive: 0x573500, emissiveIntensity: 0.35 })
    );
    group.add(center, textSprite("Center", -0.8, 0.96, 0));

    const orbitCount = Math.min(4, Math.max(2, Math.round(visual.parameters.count / 4)));
    const orbiters = [];
    for (let i = 0; i < orbitCount; i += 1) {
      const radius = 1.5 + i * 0.7;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.01, 8, 96),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0x4d9b72 : 0x5c8cc5 })
      );
      ring.rotation.x = Math.PI / 2 + i * 0.18;
      group.add(ring);

      const orbiter = new THREE.Mesh(
        new THREE.SphereGeometry(0.18 + i * 0.02, 28, 18),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0x4d9b72 : 0xf05a28 })
      );
      group.add(orbiter);
      orbiters.push({ orbiter, radius, phase: i * 1.7, tilt: i * 0.24 });
    }

    group.add(textSprite("Orbit", 1.8, 0.15, 0));
    this.scene.add(group);
    this.updaters.push((elapsed) => {
      for (const item of orbiters) {
        const t = elapsed * visual.parameters.speed + item.phase;
        item.orbiter.position.set(Math.cos(t) * item.radius, Math.sin(t * 1.3) * item.tilt, Math.sin(t) * item.radius);
      }
      center.rotation.y += 0.01;
    });
  }

  buildWave(visual) {
    const group = new THREE.Group();
    const points = [];
    const geometry = new THREE.BufferGeometry();
    const material = new THREE.LineBasicMaterial({ color: 0x62b7ff });
    const line = new THREE.Line(geometry, material);
    group.add(line, textSprite("Peak", -1.4, 1.35, 0), textSprite("Trough", 1.2, -1.15, 0));

    const particles = [];
    for (let i = 0; i < 18; i += 1) {
      const particle = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 16, 12),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf05a28 : 0xf3c24f })
      );
      particles.push(particle);
      group.add(particle);
    }

    this.scene.add(group);
    this.updaters.push((elapsed) => {
      points.length = 0;
      for (let i = 0; i < 140; i += 1) {
        const x = -4.5 + (i / 139) * 9;
        const y = Math.sin(x * visual.parameters.spread + elapsed * visual.parameters.speed * 2.2) * 0.75 * visual.parameters.intensity;
        points.push(x, y, 0);
      }
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      geometry.computeBoundingSphere();

      particles.forEach((particle, index) => {
        const x = -4 + index * 0.47;
        particle.position.set(
          x,
          Math.sin(x * visual.parameters.spread + elapsed * visual.parameters.speed * 2.2) * 0.75 * visual.parameters.intensity,
          0.24
        );
      });
    });
  }

  buildMolecule(visual) {
    const group = new THREE.Group();
    const positions = [
      [0, 0, 0],
      [1.1, 0.6, 0],
      [-1.1, 0.6, 0],
      [0, -1.1, 0.35],
      [0.95, -0.85, -0.45],
      [-0.95, -0.85, -0.45]
    ];
    const atoms = positions.map((position, index) => {
      const atom = new THREE.Mesh(
        new THREE.SphereGeometry(index === 0 ? 0.42 : 0.28, 32, 22),
        new THREE.MeshStandardMaterial({ color: index === 0 ? 0xf05a28 : index % 2 ? 0x5c8cc5 : 0x4d9b72 })
      );
      atom.position.set(...position);
      group.add(atom);
      return atom;
    });

    for (let i = 1; i < atoms.length; i += 1) {
      group.add(cylinderBetween(atoms[0].position, atoms[i].position, 0.055, 0xd7dfe7));
    }
    group.add(textSprite("Bond", 0.2, 0.72, 0.2), textSprite("Particle", -1.45, 1.0, 0));

    this.scene.add(group);
    this.updaters.push((elapsed) => {
      group.rotation.y = elapsed * 0.45 * visual.parameters.speed;
      atoms.forEach((atom, index) => {
        atom.scale.setScalar(1 + Math.sin(elapsed * 2.2 + index) * 0.04 * visual.parameters.intensity);
      });
    });
  }

  buildField(visual) {
    const group = new THREE.Group();
    const source = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 40, 24),
      new THREE.MeshStandardMaterial({ color: 0xf05a28, emissive: 0x4c1607, emissiveIntensity: 0.4 })
    );
    group.add(source, textSprite("Source", -0.62, 0.82, 0));

    const rings = [];
    for (let i = 0; i < 7; i += 1) {
      const radius = 0.8 + i * 0.45;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.008, 8, 96),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0x4d9b72 : 0x5c8cc5, transparent: true, opacity: 0.55 })
      );
      ring.rotation.x = Math.PI / 2;
      rings.push(ring);
      group.add(ring);
    }

    const test = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0xf3c24f })
    );
    group.add(test, textSprite("Response", 1.8, 0.4, 0));

    this.scene.add(group);
    this.updaters.push((elapsed) => {
      rings.forEach((ring, index) => {
        ring.scale.setScalar(1 + Math.sin(elapsed * visual.parameters.speed + index) * 0.03);
        ring.rotation.z += 0.002 * (index + 1);
      });
      test.position.set(Math.cos(elapsed * visual.parameters.speed) * 2.6, Math.sin(elapsed * 1.3) * 0.35, Math.sin(elapsed * visual.parameters.speed) * 2.6);
    });
  }

  buildSystem(visual) {
    const group = new THREE.Group();
    const count = Math.min(10, Math.max(5, Math.round(visual.parameters.count)));
    const nodes = [];
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const radius = i === 0 ? 0 : 2.2 + Math.sin(i) * 0.4;
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(i === 0 ? 0.32 : 0.22, 24, 16),
        new THREE.MeshStandardMaterial({ color: i === 0 ? 0xf3c24f : i % 2 ? 0x5c8cc5 : 0x4d9b72 })
      );
      node.position.set(Math.cos(angle) * radius, Math.sin(i * 1.7) * 0.45, Math.sin(angle) * radius);
      nodes.push(node);
      group.add(node);
      if (i > 0) {
        group.add(cylinderBetween(nodes[0].position, node.position, 0.025, 0xaebbc8));
      }
    }

    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0xf05a28, emissive: 0x391103, emissiveIntensity: 0.7 })
    );
    group.add(pulse, textSprite("Input", -0.9, 0.65, 0), textSprite("Output", 2.2, 0.9, 0));

    this.scene.add(group);
    this.updaters.push((elapsed) => {
      const targetIndex = 1 + Math.floor((elapsed * visual.parameters.speed) % (nodes.length - 1));
      const target = nodes[targetIndex];
      const t = (elapsed * visual.parameters.speed) % 1;
      pulse.position.lerpVectors(nodes[0].position, target.position, t);
      group.rotation.y = Math.sin(elapsed * 0.35) * 0.18;
    });
  }
}

async function saveActiveVisual(lesson, visualId) {
  try {
    const data = await requestJson(`/api/lessons/${lesson.id}`, {
      method: "PATCH",
      body: JSON.stringify({ activeVisualId: visualId })
    });
    replaceLesson(data.lesson);
  } catch (error) {
    showToast(error.message);
  }
}

async function deleteSelectedLesson() {
  const lesson = selectedLesson();
  if (!lesson) {
    return;
  }

  const confirmed = window.confirm(`Delete "${lesson.title}"?`);
  if (!confirmed) {
    return;
  }

  setBusy(true);
  try {
    await requestJson(`/api/lessons/${lesson.id}`, { method: "DELETE" });
    state.lessons = state.lessons.filter((item) => item.id !== lesson.id);
    state.selectedId = state.lessons[0]?.id || null;
    state.activeVisualId = state.lessons[0]?.activeVisualId || state.lessons[0]?.visuals?.[0]?.id || null;
    showToast("Lesson deleted");
    render();
  } catch (error) {
    showToast(error.message);
  } finally {
    setBusy(false);
  }
}

function selectedLesson() {
  return state.lessons.find((lesson) => lesson.id === state.selectedId) || null;
}

function activeVisual(lesson) {
  return lesson.visuals.find((visual) => visual.id === state.activeVisualId) || lesson.visuals[0];
}

function replaceLesson(lesson) {
  state.lessons = state.lessons.map((item) => item.id === lesson.id ? lesson : item);
}

function destroyEngine() {
  if (engine) {
    engine.destroy();
    engine = null;
  }
}

function setBusy(isBusy) {
  state.busy = isBusy;
  document.body.classList.toggle("is-busy", isBusy);
  elements.explainButton.textContent = isBusy ? "Generating" : "Generate Visual Lesson";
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

function downloadJson(lesson) {
  const blob = new Blob([JSON.stringify(lesson, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slug(lesson.title)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), 3600);
}

function textSprite(text, x, y, z) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  canvas.width = 512;
  canvas.height = 160;
  context.fillStyle = "rgba(16, 25, 35, 0.72)";
  context.roundRect(8, 20, 496, 92, 20);
  context.fill();
  context.fillStyle = "#ffffff";
  context.font = "700 42px system-ui, sans-serif";
  context.fillText(text.slice(0, 22), 34, 80);
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.8, 0.56, 1);
  sprite.position.set(x, y, z);
  return sprite;
}

function cylinderBetween(start, end, radius, color) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 16);
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  return mesh;
}

function disposeObject(object) {
  object.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value?.isTexture) {
            value.dispose();
          }
        }
        material.dispose();
      }
    }
  });
}

function slug(value) {
  return String(value || "visual-lesson")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80) || "visual-lesson";
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
