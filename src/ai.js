import { randomUUID } from "node:crypto";

const defaultModel = "gpt-5.5";

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "topics", "learningOutcomes", "qualityScore", "auditNotes", "items"],
  properties: {
    title: { type: "string" },
    topics: {
      type: "array",
      minItems: 3,
      maxItems: 8,
      items: { type: "string" }
    },
    learningOutcomes: {
      type: "array",
      minItems: 2,
      maxItems: 6,
      items: { type: "string" }
    },
    qualityScore: { type: "number", minimum: 0, maximum: 100 },
    auditNotes: { type: "string" },
    items: {
      type: "array",
      minItems: 1,
      maxItems: 30,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "difficulty", "question", "options", "answer", "explanation"],
        properties: {
          type: { type: "string", enum: ["multiple_choice", "true_false", "short_answer"] },
          difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
          question: { type: "string" },
          options: {
            type: "array",
            maxItems: 6,
            items: { type: "string" }
          },
          answer: { type: "string" },
          explanation: { type: "string" }
        }
      }
    }
  }
};

export async function generateAssessment(input) {
  const normalized = normalizeInput(input);

  if (!process.env.OPENAI_API_KEY) {
    return buildPack(normalized, generateLocalAssessment(normalized), {
      generatedBy: "local-demo",
      model: "local-demo"
    });
  }

  try {
    const generated = await generateWithOpenAI(normalized);
    return buildPack(normalized, generated, {
      generatedBy: "openai",
      model: process.env.OPENAI_MODEL || defaultModel
    });
  } catch (error) {
    const generated = generateLocalAssessment(normalized);
    return buildPack(normalized, generated, {
      generatedBy: "local-demo",
      model: "local-demo",
      auditNotes: `OpenAI generation failed, so a local draft was created. ${error.message}`
    });
  }
}

export function generateLocalAssessment(input) {
  const topics = extractTopics(input.sourceText, input.subject);
  const count = Math.max(3, Math.min(input.questionCount, 12));
  const difficulties = buildDifficultySequence(count, input.difficultyMix);
  const items = Array.from({ length: count }, (_, index) => {
    const topic = topics[index % topics.length];
    const difficulty = difficulties[index] || "medium";
    const type = index % 5 === 4 ? "true_false" : "multiple_choice";

    if (type === "true_false") {
      return {
        type,
        difficulty,
        question: `True or false: ${topic} is an important concept in ${input.subject}.`,
        options: ["True", "False"],
        answer: "True",
        explanation: `The lesson material identifies ${topic} as a relevant concept for this assessment.`
      };
    }

    return {
      type,
      difficulty,
      question: `Which statement best matches the lesson focus on ${topic}?`,
      options: [
        `${topic} is connected to the main learning goal.`,
        `${topic} is unrelated to the lesson material.`,
        `${topic} should be ignored during review.`,
        `${topic} only applies after export.`
      ],
      answer: `${topic} is connected to the main learning goal.`,
      explanation: `This item checks whether the learner can connect ${topic} to the source lesson.`
    };
  });

  return {
    title: `${input.subject} ${input.grade} Assessment Pack`,
    topics,
    learningOutcomes: topics.slice(0, 4).map((topic) => `Explain and apply ${topic} in context.`),
    qualityScore: 78,
    auditNotes: "Local draft created without calling OpenAI. Review wording and answers before export.",
    items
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
              text: "Create accurate assessment packs from lesson material. Return only JSON that matches the requested schema. Keep questions age-appropriate, unambiguous, and grounded in the source material."
            }
          ]
        },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: JSON.stringify({
                subject: input.subject,
                grade: input.grade,
                questionCount: input.questionCount,
                difficultyMix: input.difficultyMix,
                sourceText: input.sourceText
              })
            }
          ]
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "assessment_pack",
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

function buildPack(input, generated, metadata) {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    title: generated.title || `${input.subject} Assessment Pack`,
    subject: input.subject,
    grade: input.grade,
    sourceText: input.sourceText,
    topics: generated.topics || [],
    learningOutcomes: generated.learningOutcomes || [],
    qualityScore: Number(generated.qualityScore || 0),
    auditNotes: metadata.auditNotes || generated.auditNotes || "",
    items: normalizeItems(generated.items || []),
    status: "generated",
    reviewer: "",
    generatedBy: metadata.generatedBy,
    model: metadata.model,
    createdAt: now,
    updatedAt: now
  };
}

function normalizeInput(input = {}) {
  const subject = String(input.subject || "").trim();
  const grade = String(input.grade || "").trim();
  const sourceText = String(input.sourceText || "").trim();
  const questionCount = Number.parseInt(input.questionCount || "8", 10);
  const difficultyMix = input.difficultyMix || {};

  if (!subject) {
    throw new Error("Subject is required");
  }
  if (!grade) {
    throw new Error("Grade is required");
  }
  if (sourceText.length < 80) {
    throw new Error("Lesson material must be at least 80 characters");
  }

  return {
    subject,
    grade,
    sourceText,
    questionCount: Math.max(3, Math.min(Number.isFinite(questionCount) ? questionCount : 8, 30)),
    difficultyMix: {
      easy: clampNumber(difficultyMix.easy, 0, 100, 40),
      medium: clampNumber(difficultyMix.medium, 0, 100, 40),
      hard: clampNumber(difficultyMix.hard, 0, 100, 20)
    }
  };
}

function normalizeItems(items) {
  return items.map((item) => ({
    id: randomUUID(),
    type: item.type || "multiple_choice",
    difficulty: item.difficulty || "medium",
    question: item.question || "",
    options: Array.isArray(item.options) ? item.options.filter(Boolean) : [],
    answer: item.answer || "",
    explanation: item.explanation || "",
    approved: false,
    flag: ""
  }));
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

function extractTopics(text, subject) {
  const stopWords = new Set([
    "about",
    "after",
    "again",
    "also",
    "because",
    "before",
    "between",
    "could",
    "every",
    "from",
    "have",
    "into",
    "lesson",
    "more",
    "should",
    "their",
    "there",
    "these",
    "this",
    "through",
    "with",
    "would"
  ]);

  const counts = new Map();
  for (const word of text.toLowerCase().match(/[a-z][a-z-]{3,}/g) || []) {
    if (stopWords.has(word)) {
      continue;
    }
    counts.set(word, (counts.get(word) || 0) + 1);
  }

  const ranked = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => titleCase(word));

  const fallback = [subject, "Core Concepts", "Applied Practice", "Review Skills"];
  return [...new Set([...ranked, ...fallback])].slice(0, 6);
}

function buildDifficultySequence(count, mix) {
  const total = Math.max(1, mix.easy + mix.medium + mix.hard);
  const buckets = [
    ["easy", Math.round((count * mix.easy) / total)],
    ["medium", Math.round((count * mix.medium) / total)],
    ["hard", Math.round((count * mix.hard) / total)]
  ];

  const sequence = buckets.flatMap(([difficulty, amount]) => Array.from({ length: amount }, () => difficulty));
  while (sequence.length < count) {
    sequence.push("medium");
  }
  return sequence.slice(0, count);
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
