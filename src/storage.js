import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, "..", "data");
const dataFile = path.join(dataDir, "lessons.json");

export async function listLessons() {
  const lessons = await readLessons();
  return lessons.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function getLesson(id) {
  const lessons = await readLessons();
  return lessons.find((lesson) => lesson.id === id) || null;
}

export async function createLesson(lesson) {
  const lessons = await readLessons();
  const now = new Date().toISOString();
  const saved = {
    id: lesson.id || randomUUID(),
    createdAt: lesson.createdAt || now,
    updatedAt: now,
    status: lesson.status || "ready",
    ...lesson
  };
  lessons.unshift(saved);
  await writeLessons(lessons);
  return saved;
}

export async function updateLesson(id, patch) {
  const lessons = await readLessons();
  const index = lessons.findIndex((lesson) => lesson.id === id);
  if (index === -1) {
    return null;
  }

  const current = lessons[index];
  const updated = {
    ...current,
    ...sanitizePatch(patch),
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString()
  };

  lessons[index] = updated;
  await writeLessons(lessons);
  return updated;
}

export async function deleteLesson(id) {
  const lessons = await readLessons();
  const next = lessons.filter((lesson) => lesson.id !== id);
  if (next.length === lessons.length) {
    return false;
  }
  await writeLessons(next);
  return true;
}

async function readLessons() {
  await mkdir(dataDir, { recursive: true });
  try {
    const contents = await readFile(dataFile, "utf8");
    const parsed = JSON.parse(contents);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function writeLessons(lessons) {
  await mkdir(dataDir, { recursive: true });
  const tmpFile = `${dataFile}.${process.pid}.tmp`;
  await writeFile(tmpFile, `${JSON.stringify(lessons, null, 2)}\n`, "utf8");
  await rename(tmpFile, dataFile);
}

function sanitizePatch(patch) {
  const allowed = [
    "activeVisualId",
    "analogy",
    "checks",
    "keyIdea",
    "level",
    "misconceptions",
    "notes",
    "shortExplanation",
    "status",
    "title",
    "topic",
    "topics",
    "visuals"
  ];

  return Object.fromEntries(
    Object.entries(patch || {}).filter(([key]) => allowed.includes(key))
  );
}
