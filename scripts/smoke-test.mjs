import assert from "node:assert/strict";
import { generateLocalVisualLesson } from "../src/ai.js";

const lesson = generateLocalVisualLesson({
  topic: "Newton's laws of motion",
  level: "School",
  goal: "Explain forces visually",
  context: "Inertia, force, acceleration, action, reaction, and friction."
});

assert.ok(lesson.visuals.length >= 2);
assert.ok(lesson.visuals.every((visual) => visual.sceneType && visual.narration));
assert.ok(lesson.topics.length >= 3);

console.log("Smoke test passed");
