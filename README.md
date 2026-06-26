# EduFlow AssessmentOps

EduFlow AssessmentOps is a real web app for turning raw lesson material into structured assessment packs. It includes an intake form, server-side OpenAI generation, reviewer editing, approval controls, local persistence, and JSON/Markdown export.

Author: **Syad Mehedi Hasan Alvi**  
License: MIT

## Features

- Browser-based assessment operations dashboard.
- Server API built with Node.js and no runtime npm dependencies.
- OpenAI key stays on the server in `.env`; it is never exposed to browser JavaScript.
- Local fallback generator works when no API key is configured.
- Assessment packs persist locally in `data/packs.json`, which is ignored by git.
- Reviewer workflow for editing, approving, adding, deleting, and exporting questions.

## Requirements

- Node.js 18.17 or newer.
- An OpenAI API key if you want live AI generation.

## Setup

1. Create your local environment file:

```bash
cp .env.example .env
```

2. Add your API key to `.env`:

```env
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-5.5
PORT=3000
```

Do not put your API key in `public/`, `README.md`, screenshots, commits, or client-side code. `.env` is already ignored by git.

3. Run the app:

```bash
npm start
```

4. Open:

```text
http://localhost:3000
```

## Development

Run syntax checks and a local generator smoke test:

```bash
npm test
```

The project intentionally has no npm dependencies. If you later add packages, commit `package-lock.json` and keep secrets in `.env`.

## Project Structure

```text
.
|-- public/
|   |-- app.js
|   |-- favicon.svg
|   |-- index.html
|   |-- logo.svg
|   `-- styles.css
|-- scripts/
|   `-- smoke-test.mjs
|-- src/
|   |-- ai.js
|   |-- env.js
|   `-- storage.js
|-- server.js
|-- .env.example
|-- .gitignore
|-- LICENSE
`-- package.json
```

## OpenAI Key Safety

The browser calls `POST /api/generate`. That endpoint runs inside `server.js`, reads `OPENAI_API_KEY` from the server environment, and calls OpenAI from the server only. The frontend can see whether OpenAI is configured, but it never receives the key.

## GitHub Push

This repository is ready to push after you add a remote:

```bash
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git add .
git commit -m "Build EduFlow AssessmentOps web app"
git push -u origin main
```
