import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, stat } from "node:fs/promises";
import { generateAssessment } from "./src/ai.js";
import { loadEnv } from "./src/env.js";
import {
  createPack,
  deletePack,
  getPack,
  listPacks,
  updatePack
} from "./src/storage.js";

loadEnv();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");
const port = Number.parseInt(process.env.PORT || "3000", 10);

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }

    await serveStatic(response, url.pathname);
  } catch (error) {
    console.error(error);
    sendJson(response, 500, {
      error: "Internal server error",
      detail: process.env.NODE_ENV === "production" ? undefined : error.message
    });
  }
});

server.listen(port, () => {
  console.log(`EduFlow AssessmentOps running at http://localhost:${port}`);
});

async function handleApi(request, response, url) {
  const method = request.method || "GET";

  if (method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
      model: process.env.OPENAI_MODEL || "gpt-5.5"
    });
    return;
  }

  if (method === "GET" && url.pathname === "/api/packs") {
    sendJson(response, 200, { packs: await listPacks() });
    return;
  }

  if (method === "POST" && url.pathname === "/api/generate") {
    const input = await readJsonBody(request);
    const pack = await generateAssessment(input);
    const saved = await createPack(pack);
    sendJson(response, 201, { pack: saved });
    return;
  }

  const packMatch = url.pathname.match(/^\/api\/packs\/([^/]+)$/);
  if (packMatch && method === "GET") {
    const pack = await getPack(packMatch[1]);
    if (!pack) {
      sendJson(response, 404, { error: "Assessment pack not found" });
      return;
    }
    sendJson(response, 200, { pack });
    return;
  }

  if (packMatch && method === "PATCH") {
    const patch = await readJsonBody(request);
    const pack = await updatePack(packMatch[1], patch);
    if (!pack) {
      sendJson(response, 404, { error: "Assessment pack not found" });
      return;
    }
    sendJson(response, 200, { pack });
    return;
  }

  if (packMatch && method === "DELETE") {
    const deleted = await deletePack(packMatch[1]);
    sendJson(response, deleted ? 204 : 404, deleted ? null : { error: "Assessment pack not found" });
    return;
  }

  sendJson(response, 404, { error: "Route not found" });
}

async function serveStatic(response, pathname) {
  const safePath = normalizePublicPath(pathname);
  const candidates = safePath === "/" ? ["/index.html"] : [safePath, `${safePath}.html`];

  for (const candidate of candidates) {
    const filePath = path.join(publicDir, candidate);
    if (!filePath.startsWith(publicDir)) {
      continue;
    }

    try {
      const fileStat = await stat(filePath);
      if (!fileStat.isFile()) {
        continue;
      }
      const ext = path.extname(filePath).toLowerCase();
      response.writeHead(200, {
        "Content-Type": contentTypes[ext] || "application/octet-stream",
        "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=3600"
      });
      response.end(await readFile(filePath));
      return;
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("Not found");
}

function normalizePublicPath(pathname) {
  const decoded = decodeURIComponent(pathname);
  return path.posix.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, "/");
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1_500_000) {
      throw new Error("Request body is too large");
    }
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });

  if (statusCode === 204 || payload === null) {
    response.end();
    return;
  }

  response.end(JSON.stringify(payload));
}
