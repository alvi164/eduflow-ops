import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, stat } from "node:fs/promises";
import { generateVisualLesson } from "./src/ai.js";
import { loadEnv } from "./src/env.js";
import {
  createLesson,
  deleteLesson,
  getLesson,
  listLessons,
  updateLesson
} from "./src/storage.js";

loadEnv();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");
const vendorFiles = new Map([
  ["/vendor/three.module.js", path.join(__dirname, "node_modules", "three", "build", "three.module.js")]
]);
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

    if (url.pathname.startsWith("/vendor/")) {
      await serveVendor(response, url.pathname);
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
  console.log(`EduFlow Visual Engine running at http://localhost:${port}`);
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

  if (method === "GET" && url.pathname === "/api/lessons") {
    sendJson(response, 200, { lessons: await listLessons() });
    return;
  }

  if (method === "POST" && url.pathname === "/api/explain") {
    const input = await readJsonBody(request);
    const lesson = await generateVisualLesson(input);
    const saved = await createLesson(lesson);
    sendJson(response, 201, { lesson: saved });
    return;
  }

  const lessonMatch = url.pathname.match(/^\/api\/lessons\/([^/]+)$/);
  if (lessonMatch && method === "GET") {
    const lesson = await getLesson(lessonMatch[1]);
    if (!lesson) {
      sendJson(response, 404, { error: "Visual lesson not found" });
      return;
    }
    sendJson(response, 200, { lesson });
    return;
  }

  if (lessonMatch && method === "PATCH") {
    const patch = await readJsonBody(request);
    const lesson = await updateLesson(lessonMatch[1], patch);
    if (!lesson) {
      sendJson(response, 404, { error: "Visual lesson not found" });
      return;
    }
    sendJson(response, 200, { lesson });
    return;
  }

  if (lessonMatch && method === "DELETE") {
    const deleted = await deleteLesson(lessonMatch[1]);
    sendJson(response, deleted ? 204 : 404, deleted ? null : { error: "Visual lesson not found" });
    return;
  }

  sendJson(response, 404, { error: "Route not found" });
}

async function serveVendor(response, pathname) {
  const filePath = vendorFiles.get(pathname);
  if (!filePath) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  response.writeHead(200, {
    "Content-Type": "text/javascript; charset=utf-8",
    "Cache-Control": "public, max-age=86400"
  });
  response.end(await readFile(filePath));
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
