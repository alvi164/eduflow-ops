# Security Policy

## Reporting a vulnerability

Please report suspected vulnerabilities privately to the repository owner
(Syad Mehedi Hasan Alvi) via GitHub — for example with a private security
advisory on this repository if available — rather than opening a public issue
with exploit details. Include reproduction steps and impact; you should get an
acknowledgement before any public disclosure.

## Scope and good practice

- **Secrets:** `OPENAI_API_KEY` and UiPath credentials must live only in a
  local, uncommitted `backend/.env`, the shell environment, or UiPath
  Orchestrator / Integration Service credentials. Never commit `.env` or put
  keys in frontend JavaScript (`web/`).
- **Demo mode:** with no API key configured the backend returns deterministic
  local-fallback data, so the demo never needs a real key.
- **CORS:** the API only allows the origins in `CORS_ORIGINS`
  (local dashboard origins by default). Tighten this before any deployment.
- **Deployment:** the bundled Docker setup is for local demos. The Flask
  development server is not a production WSGI server; put a production server
  and TLS in front of it, and keep `FLASK_DEBUG` off, before exposing it.
- **Dependencies:** Dependabot watches `backend/requirements.txt` and GitHub
  Actions weekly; review and merge its PRs promptly, especially security fixes.
