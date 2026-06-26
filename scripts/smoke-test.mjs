import assert from "node:assert/strict";
import { generateLocalAssessment } from "../src/ai.js";

const pack = generateLocalAssessment({
  subject: "Physics",
  grade: "SSC",
  sourceText: "Newton's laws describe motion, inertia, force, acceleration, action, reaction, friction, and balanced or unbalanced forces in physical systems.",
  questionCount: 6,
  difficultyMix: {
    easy: 40,
    medium: 40,
    hard: 20
  }
});

assert.equal(pack.items.length, 6);
assert.ok(pack.topics.length >= 3);
assert.ok(pack.items.every((item) => item.question && item.answer));

console.log("Smoke test passed");
