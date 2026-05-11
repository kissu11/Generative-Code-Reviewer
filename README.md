# AI Code Review Platform

Fullstack web app for uploading, cloning, and analyzing code projects. It reports security findings, code-quality issues, duplicate blocks, summary metrics, and Groq/LangChain AI suggestions with file and line locations.

## Run Locally

```bash
npm run install:all
cp backend/.env.example backend/.env
npm run dev
```

Frontend: `http://localhost:5173`
Backend: `http://localhost:4000`

AI suggestions are optional. Add `GROQ_API_KEY` to `backend/.env` to enable model-backed explanations; otherwise the backend returns deterministic local suggestions. The default model is `llama-3.3-70b-versatile`; set `GROQ_MODEL=llama-3.1-8b-instant` for a faster, cheaper option.

## Docker

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

Frontend: `http://localhost:5173`
Backend: `http://localhost:4000`

## MVP Features

- JWT login/signup with a local JSON store
- ZIP upload analysis
- Git repository URL analysis
- Browser folder upload via `webkitdirectory`
- Static analysis heuristics across common web/backend project files
- Security pattern checks
- Duplicate block detection
- Chunked Groq/LangChain review batches for larger projects
- Report dashboard with severity/type filters and line-level recommendations
