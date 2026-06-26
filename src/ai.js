import { randomUUID } from "node:crypto";

const defaultModel = "gpt-5.5";

const schema = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "topic",
    "level",
    "shortExplanation",
    "keyIdea",
    "analogy",
    "topics",
    "misconceptions",
    "checks",
    "visuals"
  ],
  properties: {
    title: { type: "string" },
    topic: { type: "string" },
    level: { type: "string" },
    shortExplanation: { type: "string" },
    keyIdea: { type: "string" },
    analogy: { type: "string" },
    topics: {
      type: "array",
      minItems: 3,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "simpleExplanation", "whyItMatters"],
        properties: {
          name: { type: "string" },
          simpleExplanation: { type: "string" },
          whyItMatters: { type: "string" }
        }
      }
    },
    misconceptions: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: { type: "string" }
    },
    checks: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "answer"],
        properties: {
          question: { type: "string" },
          answer: { type: "string" }
        }
      }
    },
    visuals: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "sceneType", "focus", "narration", "steps", "labels", "parameters"],
        properties: {
          title: { type: "string" },
          sceneType: {
            type: "string",
            enum: ["forces", "orbit", "wave", "molecule", "field", "system"]
          },
          focus: { type: "string" },
          narration: { type: "string" },
          steps: {
            type: "array",
            minItems: 3,
            maxItems: 6,
            items: { type: "string" }
          },
          labels: {
            type: "array",
            minItems: 2,
            maxItems: 6,
            items: { type: "string" }
          },
          parameters: {
            type: "object",
            additionalProperties: false,
            required: ["intensity", "speed", "count", "spread"],
            properties: {
              intensity: { type: "number", minimum: 0.1, maximum: 3 },
              speed: { type: "number", minimum: 0.1, maximum: 3 },
              count: { type: "number", minimum: 2, maximum: 20 },
              spread: { type: "number", minimum: 0.5, maximum: 5 }
            }
          }
        }
      }
    }
  }
};

export async function generateVisualLesson(input) {
  const normalized = normalizeInput(input);

  if (!process.env.OPENAI_API_KEY) {
    return buildLesson(normalized, generateLocalVisualLesson(normalized), {
      generatedBy: "local-demo",
      model: "local-demo"
    });
  }

  try {
    const generated = await generateWithOpenAI(normalized);
    return buildLesson(normalized, generated, {
      generatedBy: "openai",
      model: process.env.OPENAI_MODEL || defaultModel
    });
  } catch (error) {
    const generated = generateLocalVisualLesson(normalized);
    return buildLesson(normalized, generated, {
      generatedBy: "local-demo",
      model: "local-demo",
      notes: `OpenAI generation failed, so a local visual lesson was created. ${error.message}`
    });
  }
}

export function generateLocalVisualLesson(input) {
  const sceneType = inferSceneType(`${input.topic} ${input.context}`);
  const related = relatedSceneTypes(sceneType);
  const topicNames = extractTopicNames(input);

  return {
    title: `${input.topic} Visual Explanation`,
    topic: input.topic,
    level: input.level,
    shortExplanation: `${input.topic} becomes easier to understand when the invisible relationships are made visible and animated.`,
    keyIdea: `Watch what changes, what stays stable, and how one part affects another part over time.`,
    analogy: localAnalogy(sceneType, input.topic),
    topics: topicNames.map((name) => ({
      name,
      simpleExplanation: `${name} is one part of the larger idea behind ${input.topic}.`,
      whyItMatters: `It helps explain what the visual demonstration is showing.`
    })),
    misconceptions: [
      `A visual model is a simplified representation, not the real object at exact scale.`,
      `Motion in the scene shows relationships; it does not always match real speed.`
    ],
    checks: [
      {
        question: `What changes first in the ${input.topic} visual?`,
        answer: `The moving part changes first, then the related parts respond.`
      },
      {
        question: `What does the main shape or motion represent?`,
        answer: `It represents the central relationship in the topic.`
      }
    ],
    visuals: [sceneType, ...related].slice(0, 3).map((type, index) => localVisual(type, input.topic, index))
  };
}

async function generateWithOpenAI(input) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || defaultModel,
      input: [
        {
          role: "developer",
          content: [
            {
              type: "input_text",
              text: "Create simple, accurate visual lessons. Return only JSON matching the schema. Each visual must map to a 3D scene type and explain what the viewer should understand from the animation."
            }
          ]
        },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: JSON.stringify({
                topic: input.topic,
                level: input.level,
                goal: input.goal,
                context: input.context
              })
            }
          ]
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "visual_lesson",
          strict: true,
          schema
        }
      }
    })
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error?.message || `OpenAI request failed with ${response.status}`);
  }

  const outputText = extractOutputText(payload);
  if (!outputText) {
    throw new Error("OpenAI response did not include text output");
  }

  return JSON.parse(outputText);
}

function buildLesson(input, generated, metadata) {
  const now = new Date().toISOString();
  const visuals = normalizeVisuals(generated.visuals || [], input.topic);

  return {
    id: randomUUID(),
    title: generated.title || `${input.topic} Visual Lesson`,
    topic: generated.topic || input.topic,
    level: generated.level || input.level,
    goal: input.goal,
    context: input.context,
    shortExplanation: generated.shortExplanation || "",
    keyIdea: generated.keyIdea || "",
    analogy: generated.analogy || "",
    topics: normalizeTopics(generated.topics || [], input.topic),
    misconceptions: generated.misconceptions || [],
    checks: generated.checks || [],
    visuals,
    activeVisualId: visuals[0]?.id || "",
    notes: metadata.notes || "",
    status: "ready",
    generatedBy: metadata.generatedBy,
    model: metadata.model,
    createdAt: now,
    updatedAt: now
  };
}

function normalizeInput(input = {}) {
  const topic = String(input.topic || "").trim();
  const level = String(input.level || "Beginner").trim();
  const goal = String(input.goal || "Understand the topic clearly").trim();
  const context = String(input.context || "").trim();

  if (!topic) {
    throw new Error("Topic is required");
  }

  return {
    topic,
    level,
    goal,
    context
  };
}

function normalizeVisuals(visuals, topic) {
  const fallback = [localVisual(inferSceneType(topic), topic, 0)];
  return (visuals.length ? visuals : fallback).map((visual, index) => ({
    id: visual.id || randomUUID(),
    title: visual.title || `${topic} Scene ${index + 1}`,
    sceneType: allowedSceneType(visual.sceneType),
    focus: visual.focus || topic,
    narration: visual.narration || `This scene shows ${topic} as a moving relationship.`,
    steps: Array.isArray(visual.steps) && visual.steps.length ? visual.steps : [
      "Identify the main object.",
      "Watch the motion or connection.",
      "Connect the motion to the explanation."
    ],
    labels: Array.isArray(visual.labels) && visual.labels.length ? visual.labels.slice(0, 6) : [topic, "Cause", "Effect"],
    parameters: {
      intensity: clampNumber(visual.parameters?.intensity, 0.1, 3, 1),
      speed: clampNumber(visual.parameters?.speed, 0.1, 3, 1),
      count: clampNumber(visual.parameters?.count, 2, 20, 8),
      spread: clampNumber(visual.parameters?.spread, 0.5, 5, 2)
    }
  }));
}

function normalizeTopics(topics, topic) {
  if (!topics.length) {
    return extractTopicNames({ topic, context: "" }).map((name) => ({
      name,
      simpleExplanation: `${name} is a key part of ${topic}.`,
      whyItMatters: "It appears in the visual explanation."
    }));
  }
  return topics;
}

function extractOutputText(payload) {
  if (typeof payload.output_text === "string") {
    return payload.output_text;
  }

  for (const output of payload.output || []) {
    for (const content of output.content || []) {
      if (content.type === "output_text" && typeof content.text === "string") {
        return content.text;
      }
      if (typeof content.text === "string") {
        return content.text;
      }
    }
  }

  return "";
}

function localVisual(sceneType, topic, index) {
  const titles = {
    forces: "Force and Motion",
    orbit: "Orbiting Relationship",
    wave: "Wave Transfer",
    molecule: "Particle Structure",
    field: "Field Influence",
    system: "Connected System"
  };

  return {
    title: `${titles[sceneType]} ${index + 1}`,
    sceneType,
    focus: topic,
    narration: narrationFor(sceneType, topic),
    steps: stepsFor(sceneType),
    labels: labelsFor(sceneType, topic),
    parameters: {
      intensity: 1 + index * 0.25,
      speed: 1 + index * 0.2,
      count: 7 + index * 2,
      spread: 2 + index * 0.4
    }
  };
}

function inferSceneType(text) {
  const value = text.toLowerCase();
  if (/(wave|sound|light|frequency|amplitude|vibration)/.test(value)) {
    return "wave";
  }
  if (/(force|motion|newton|friction|acceleration|velocity|inertia)/.test(value)) {
    return "forces";
  }
  if (/(atom|electron|planet|orbit|solar|gravity|nucleus)/.test(value)) {
    return "orbit";
  }
  if (/(molecule|chemical|bond|cell|protein|compound|reaction)/.test(value)) {
    return "molecule";
  }
  if (/(field|magnet|electric|charge|gravity|potential)/.test(value)) {
    return "field";
  }
  return "system";
}

function relatedSceneTypes(sceneType) {
  const map = {
    forces: ["wave", "system"],
    orbit: ["field", "system"],
    wave: ["forces", "system"],
    molecule: ["orbit", "system"],
    field: ["orbit", "forces"],
    system: ["forces", "field"]
  };
  return map[sceneType] || ["forces", "wave"];
}

function allowedSceneType(sceneType) {
  return ["forces", "orbit", "wave", "molecule", "field", "system"].includes(sceneType)
    ? sceneType
    : "system";
}

function extractTopicNames(input) {
  const text = `${input.topic} ${input.context}`.toLowerCase();
  const words = text.match(/[a-z][a-z-]{3,}/g) || [];
  const stopWords = new Set(["about", "with", "from", "that", "this", "topic", "learn", "explain", "using", "when", "what"]);
  const unique = [...new Set(words.filter((word) => !stopWords.has(word)).map(titleCase))];
  return [...unique, "Cause", "Effect", "Pattern", "Scale"].slice(0, 5);
}

function localAnalogy(sceneType, topic) {
  const analogies = {
    forces: `${topic} can be read like a push cart: stronger pushes create clearer changes in motion.`,
    orbit: `${topic} is like a dancer circling a partner while a central pull keeps the path organized.`,
    wave: `${topic} is like a ripple crossing water: energy travels while the material mostly oscillates.`,
    molecule: `${topic} is like a small construction kit where pieces hold shape through connections.`,
    field: `${topic} is like invisible weather around an object, guiding how nearby objects respond.`,
    system: `${topic} is like a network where changing one node can influence the others.`
  };
  return analogies[sceneType];
}

function narrationFor(sceneType, topic) {
  const narration = {
    forces: `The object changes motion when the force arrow grows or points in a different direction. This makes ${topic} visible as cause and effect.`,
    orbit: `The orbiting object keeps moving while the center shapes its path. This helps separate motion from the pull that bends the path.`,
    wave: `The wave carries a pattern across space. Peaks, troughs, speed, and spacing make the idea easier to compare.`,
    molecule: `The particles hold a structure while small motions show that matter is active at tiny scales.`,
    field: `Objects respond differently based on distance and direction. The field lines make the invisible influence visible.`,
    system: `Nodes pass influence through connections. The moving pulses show how one part can affect a larger system.`
  };
  return narration[sceneType];
}

function stepsFor(sceneType) {
  const steps = {
    forces: ["Find the object.", "Watch the force arrow.", "Compare force direction with motion.", "Notice friction opposing motion."],
    orbit: ["Find the center.", "Track the orbiting body.", "Notice the curved path.", "Connect the path to central pull."],
    wave: ["Find the baseline.", "Watch peaks and troughs.", "Compare wavelength and amplitude.", "Follow energy transfer."],
    molecule: ["Find the bonded particles.", "Compare particle size and position.", "Watch vibration.", "Connect structure to behavior."],
    field: ["Find the source.", "Trace the field lines.", "Compare near and far strength.", "Watch the test object respond."],
    system: ["Find each node.", "Follow the moving pulse.", "Watch branching connections.", "Identify cause and response."]
  };
  return steps[sceneType];
}

function labelsFor(sceneType, topic) {
  const labels = {
    forces: [topic, "Force", "Motion", "Friction"],
    orbit: [topic, "Center", "Orbit", "Pull"],
    wave: [topic, "Peak", "Trough", "Wavelength"],
    molecule: [topic, "Particle", "Bond", "Vibration"],
    field: [topic, "Source", "Field", "Response"],
    system: [topic, "Input", "Connection", "Output"]
  };
  return labels[sceneType];
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, number));
}

function titleCase(word) {
  return word
    .split("-")
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}
