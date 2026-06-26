# EduFlow Visual Engine

EduFlow Visual Engine explains topics with live 3D demonstrations. It generates a structured lesson, maps the lesson to animated Three.js scenes, and keeps the OpenAI API key on the server.

Author: **Syad Mehedi Hasan Alvi**  
License: MIT

## Features

- Topic-to-visual lesson generation.
- Live 3D demonstrations for forces, orbits, waves, molecules, fields, and connected systems.
- Server-side OpenAI integration with a local fallback generator.
- Lesson history persisted in `data/lessons.json`, ignored by git.
- Local Three.js dependency served from the Node app.
- JSON export for generated visual lessons.

## Requirements

- Node.js 18.17 or newer.
- An OpenAI API key for live AI generation.

## Setup

Create your local environment file:

```bash
cp .env.example .env
```

Add your key to `.env`:

```env
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-5.5
PORT=3000
```

Never commit `.env`. The browser calls your server, and only the server reads `OPENAI_API_KEY`.

Install dependencies:

```bash
npm install
```

Run the app:

```bash
npm start
```

Open:

```text
http://localhost:3000
```

## Development

Run checks:

```bash
npm test
```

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
|-- LICENSE
|-- package-lock.json
`-- package.json
```

## GitHub Push

```bash
git add .
git commit -m "Add visual learning engine"
git push
```
