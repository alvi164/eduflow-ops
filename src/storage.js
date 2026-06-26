import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, "..", "data");
const dataFile = path.join(dataDir, "packs.json");

export async function listPacks() {
  const packs = await readPacks();
  return packs.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

export async function getPack(id) {
  const packs = await readPacks();
  return packs.find((pack) => pack.id === id) || null;
}

export async function createPack(pack) {
  const packs = await readPacks();
  const now = new Date().toISOString();
  const saved = {
    id: pack.id || randomUUID(),
    createdAt: pack.createdAt || now,
    updatedAt: now,
    status: pack.status || "generated",
    ...pack
  };
  packs.unshift(saved);
  await writePacks(packs);
  return saved;
}

export async function updatePack(id, patch) {
  const packs = await readPacks();
  const index = packs.findIndex((pack) => pack.id === id);
  if (index === -1) {
    return null;
  }

  const current = packs[index];
  const updated = {
    ...current,
    ...sanitizePatch(patch),
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString()
  };

  packs[index] = updated;
  await writePacks(packs);
  return updated;
}

export async function deletePack(id) {
  const packs = await readPacks();
  const next = packs.filter((pack) => pack.id !== id);
  if (next.length === packs.length) {
    return false;
  }
  await writePacks(next);
  return true;
}

async function readPacks() {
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

async function writePacks(packs) {
  await mkdir(dataDir, { recursive: true });
  const tmpFile = `${dataFile}.${process.pid}.tmp`;
  await writeFile(tmpFile, `${JSON.stringify(packs, null, 2)}\n`, "utf8");
  await rename(tmpFile, dataFile);
}

function sanitizePatch(patch) {
  const allowed = [
    "auditNotes",
    "grade",
    "items",
    "learningOutcomes",
    "qualityScore",
    "reviewer",
    "sourceText",
    "status",
    "subject",
    "title",
    "topics"
  ];

  return Object.fromEntries(
    Object.entries(patch || {}).filter(([key]) => allowed.includes(key))
  );
}
