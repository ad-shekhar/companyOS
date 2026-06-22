<div align="center">

# 🛰️ Orion

### An AI Operating Layer for Engineering Incident Response

**Detect → Research → Diagnose → Remediate** — an autonomous agent pipeline that resolves
infrastructure incidents end-to-end, behind a strict **human-approval gate**.
Nothing touches your infra until an operator says yes.

[![Phase 1](https://img.shields.io/badge/Phase%201%20(POC)-Complete-22c55e?style=flat-square)](docs/PRD.docx)
[![Backend](https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](backend/)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2014-000000?style=flat-square&logo=next.js&logoColor=white)](frontend/)
[![Agents](https://img.shields.io/badge/Agents-LangGraph-ff6f00?style=flat-square)](backend/src/agents/)
[![LLM](https://img.shields.io/badge/LLM-Gemini%202.5%20Flash-4285F4?style=flat-square&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

</div>

---

## 📄 Source of Truth

The full plan — vision, phases, architecture, tech-stack rationale, and team allocation — lives in the Product Requirements Document:

> ### 📘 [`docs/PRD.docx`](docs/PRD.docx) — **Orion PRD v1.1**

This README is a quick orientation. For anything beyond *"what is this and how do I run it,"* read the PRD.

---

## 🏗 Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                       Next.js Frontend  ·  Port 3000                     │
│   Landing · Dashboard · Incident Detail · Analytics · Brain · Agents     │
│                       Integrations · Global NavBar                       │
└──────────────────────────────┬───────────────────────────────────────────┘
                               │   REST  /  SSE   ( http://localhost:8001 )
┌──────────────────────────────▼───────────────────────────────────────────┐
│                        FastAPI Backend  ·  Port 8001                     │
│                                                                          │
│   ┌──────────────────────────────────────────────────────────────────┐  │
│   │                      LangGraph Agent Pipeline                      │  │
│   │   Monitor → Research → Enrichment → Synthesis → [HiTL] → Executor  │  │
│   └──────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│   ┌───────────────┐  ┌────────────────┐  ┌───────────────────────────┐  │
│   │  Connector    │  │   SQLite       │  │   Qdrant (local disk)     │  │
│   │  Hub          │  │   • incidents  │  │   • past_incidents        │  │
│   │  GitHub·Jira  │  │   • audit log  │  │   • knowledge_brain       │  │
│   │  Slack·Prom.  │  │   • property   │  │   • negative_signals      │  │
│   │  ·Datadog     │  │     graph      │  │     (learning loop)       │  │
│   └───────────────┘  └────────────────┘  └───────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 🤖 The Agent Pipeline

```
   Alert In
      │
      ▼
  ┌─────────┐   ┌──────────┐   ┌────────────┐   ┌───────────┐
  │ Monitor │──▶│ Research │──▶│ Enrichment │──▶│ Synthesis │
  └─────────┘   └──────────┘   └────────────┘   └─────┬─────┘
                                                       │
                                    ╔══════════════════▼══════════════════╗
                                    ║   INTERRUPT · Human Approval Gate    ║
                                    ╚══════════════════╤══════════════════╝
                                          Approve ─────┤───── Reject
                                              │         │        │
                                              ▼         │        ▼
                                       ┌─────────────┐  │   ┌──────────────────┐
                                       │ SRE Executor│  │   │ Logged as a       │
                                       │  → Done ✓   │  │   │ negative signal ✗ │
                                       └─────────────┘  │   └──────────────────┘
```

| Agent | Role | Powered By |
|-------|------|-----------|
| **Monitor** | Parses the alert, classifies severity | LangGraph StateGraph |
| **Research** | Semantic search over past incidents + Knowledge Brain | Qdrant + Gemini embeddings |
| **Enrichment** | Pulls related context from connectors (GitHub, Jira, Slack, Prometheus, Datadog) | Connector Hub |
| **Synthesis** | Generates RCA + fix plan + confidence + risk | Gemini 2.5 Flash |
| **SRE Executor** | Applies the *approved* fix and verifies recovery | Simulated kubectl / API calls |

> 🧠 **Learning loop:** every operator rejection is written to the `negative_signals` collection. On future incidents the Research agent surfaces those rejections, so the system *remembers what not to suggest.*

---

## 🚀 Quick Start

The app runs with **zero configuration** — without a Gemini key it falls back to rule-based synthesis and mock connector data.

### Backend — FastAPI · port 8001

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows  ·  source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
uvicorn src.main:app --reload --port 8001
```

### Frontend — Next.js · port 3000

```bash
cd frontend
npm install
npm run dev
```

Then open **http://localhost:3000** — interactive API docs at **http://localhost:8001/docs**.

> 💡 On Windows you can launch both at once from the repo root with `.\start.ps1`.

### Optional — enable real AI

Add `backend/.env` with `GEMINI_API_KEY=...` to use Gemini 2.5 Flash (and Gemini embeddings) instead of the local fallbacks.

```env
GEMINI_API_KEY=your-google-gemini-api-key   # full AI RCA (rule-based fallback without it)
USE_LOCAL_QDRANT=True                        # local disk mode — no external service
SLACK_WEBHOOK_URL=...                        # optional · Slack notifications
GITHUB_TOKEN=...                             # optional · GitHub enrichment
PAGERDUTY_KEY=...                            # optional · PagerDuty sync
```

---

## 🧱 Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | Next.js 14 · TypeScript · Tailwind CSS · Framer Motion |
| **Backend** | FastAPI (Python) · Uvicorn |
| **Agent runtime** | LangGraph — `StateGraph` + `MemorySaver` checkpointer · `interrupt_before` human gate |
| **LLM** | Google Gemini 2.5 Flash *(rule-based fallback when no key)* |
| **Embeddings** | Google `text-embedding-004` *(deterministic fallback)* |
| **Vector store** | Qdrant, local disk — `past_incidents` · `knowledge_brain` · `negative_signals` |
| **Persistence** | SQLite — incidents, decision audit log, and property graph |
| **Connectors** | GitHub · Jira · Slack · Prometheus · Datadog *(+ mock fallbacks)* |

---

## 🔌 Key API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET`  | `/health` | Backend health check |
| `GET`  | `/api/v1/system/status` | Full system status (Gemini, Qdrant, incidents, agents) |
| `GET`  | `/api/v1/incidents` | List all incidents |
| `POST` | `/api/v1/incidents/trigger` | Trigger a new incident workflow |
| `POST` | `/api/v1/incidents/{id}/approve` | Approve or reject the AI's proposed action |
| `GET`  | `/api/v1/incidents/{id}/stream` | SSE stream for real-time incident updates |
| `GET`  | `/api/v1/workflows` | List workflow definitions from the registry |
| `GET`  | `/api/v1/analytics` | Aggregated analytics metrics |
| `POST` | `/api/v1/brain/ingest/{text\|url\|file}` | Ingest knowledge into the Knowledge Brain |
| `GET`  | `/api/v1/integrations/status` | Slack / GitHub / PagerDuty / Jira / Prometheus / Datadog config |

Interactive docs: **http://localhost:8001/docs**

---

## 🖥 Frontend Pages

| Page | URL | Description |
|------|-----|-------------|
| Landing | `/` | Marketing homepage with animated live-demo terminal |
| Dashboard | `/dashboard` | Incident list, KPI cards, AI team status, incident simulator |
| Incident Detail | `/incidents/[id]` | Live pipeline progress, approval gate, RCA, timeline |
| Analytics | `/analytics` | MTTR, resolution rates, service breakdown, agent performance |
| Knowledge Brain | `/brain` | Ingest runbooks / docs / URLs / PDFs into the AI knowledge base |
| AI Agents | `/agents` | Agent cards, pipeline explainer, approval-gate explainer |
| Integrations | `/integrations` | Connector status + live connection tests |

---

## 🔒 Human-in-the-Loop by Design

> **No change is ever made without explicit operator approval.**

The LangGraph graph halts at the approval gate via `interrupt_before`. The fix is applied **only** after you call
`POST /api/v1/incidents/{id}/approve` with `{"approved": true}`. Reject, and the incident is closed with no infra
changes — and the rejection becomes a `negative_signal` the system learns from.

---

## 📁 Project Structure

```
orion/
├── backend/
│   └── src/
│       ├── agents/         # LangGraph incident pipeline (the core)
│       ├── connectors/     # GitHub, Jira, Slack, Prometheus, Datadog (+ hub & mocks)
│       ├── database/       # Qdrant vector store + SQLite property graph
│       ├── registry/       # YAML workflow definitions
│       ├── routers/        # Knowledge Brain, analytics, integrations, mocks
│       ├── config.py       # Settings (reads backend/.env)
│       └── main.py         # FastAPI app: incident, approval, and SSE endpoints
├── frontend/
│   └── src/
│       ├── app/            # Pages: dashboard, incident detail, brain, analytics, …
│       ├── components/     # Shared UI (NavBar)
│       └── utils/api.ts    # Typed API client
├── docs/
│   ├── PRD.docx            # Source of truth (PRD v1.1)
│   └── archive/            # Superseded v0 blueprint
├── concept_doc/            # Architecture diagrams
└── start.ps1               # Dev launcher (Windows)
```

---

<div align="center">

**Orion** · Built for the closed-loop, human-approved future of incident response.

📘 Read the [PRD](docs/PRD.docx) for the full story.

</div>
