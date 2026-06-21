# CompanyOS

CompanyOS is an AI operating layer for engineering incident response: an agent pipeline that detects, researches, diagnoses, and remediates infrastructure incidents under a strict closed-loop human-approval gate — nothing is changed until an operator approves it. It is built to generalize from incident response into a broader company workflow platform.

> **Phase 1 (POC) is complete** and runs end-to-end on a developer laptop — alert in, AI diagnosis, human approval, remediation, and a learning loop that remembers rejected fixes.

## 📄 Source of truth

The full plan — vision, phases, architecture, tech-stack rationale, and team allocation — lives in the Product Requirements Document:

**[`docs/PRD.docx`](docs/PRD.docx) — CompanyOS PRD v1.1**

This README is only a quick orientation. For anything beyond "what is this and how do I run it," read the PRD.

## 🚀 Quick start

The app runs with **zero configuration** — without a Gemini key it falls back to rule-based synthesis and mock connector data.

### Backend (FastAPI, port 8001)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows  ·  source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
uvicorn src.main:app --reload --port 8001
```

### Frontend (Next.js, port 3000)

```bash
cd frontend
npm install
npm run dev
```

Then open **http://localhost:3000** (interactive API docs at **http://localhost:8001/docs**).

On Windows you can launch both at once from the repo root with `.\start.ps1`.

### Optional: enable real AI

Add `backend/.env` with `GEMINI_API_KEY=...` to use Gemini 2.5 Flash (and Gemini embeddings) instead of the local fallbacks.

## 🧪 Running tests

There's an end-to-end smoke test for the incident-response happy path. It needs **no API keys** — it runs entirely on the offline fallbacks (in-memory Qdrant, rule-based synthesis, mock connector data) and uses an isolated temp database.

```bash
pip install -r backend/requirements.txt   # includes pytest (one-time)
pytest backend/tests/ -v                   # run from the repo root
```

The same suite runs in CI on every push (see `.github/workflows/ci.yml`).

## 🧱 Tech stack

| Layer | Technology |
|-------|-----------|
| Backend | FastAPI (Python), Uvicorn |
| Agent runtime | LangGraph — StateGraph + MemorySaver checkpointer, `interrupt_before` human gate |
| LLM | Google Gemini 2.5 Flash (rule-based fallback when no key) |
| Vector store | Qdrant, local disk — `past_incidents`, `knowledge_brain`, `negative_signals` |
| Persistence | SQLite — incidents, decision audit log, and property graph |
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Framer Motion |

## 📁 Project structure

```
companyOS/
├── backend/
│   └── src/
│       ├── agents/        # LangGraph incident pipeline (the core)
│       ├── connectors/    # GitHub, Jira, Slack, Prometheus, Datadog (+ mock fallbacks)
│       ├── database/      # Qdrant vector store + SQLite property graph
│       ├── registry/      # YAML workflow definitions
│       ├── routers/       # Knowledge Brain, analytics, integrations APIs
│       ├── config.py      # Settings (reads backend/.env)
│       └── main.py        # FastAPI app: incident, approval, and SSE endpoints
├── frontend/
│   └── src/
│       ├── app/           # Pages: dashboard, incident detail, brain, analytics, …
│       ├── components/    # Shared UI (NavBar)
│       └── utils/api.ts   # Typed API client
├── docs/
│   ├── PRD.docx           # Source of truth (PRD v1.1)
│   └── archive/           # Superseded v0 blueprint
└── start.ps1              # Dev launcher (Windows)
```
