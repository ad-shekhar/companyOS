# CompanyOS — AI-Powered Incident Response

CompanyOS is a full-stack, production-grade **autonomous incident response platform** featuring a human-in-the-loop agentic workflow. An AI agent swarm automatically detects, investigates, diagnoses, and remediates infrastructure incidents — while always waiting for your approval before touching anything.

---

## 🏗 Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                        Next.js Frontend (Port 3000)                   │
│  Landing · Dashboard · Incident Detail · Analytics · Brain · Agents  │
│                         Integrations · NavBar                         │
└──────────────────────────┬───────────────────────────────────────────┘
                           │  REST / SSE  (http://localhost:8001)
┌──────────────────────────▼───────────────────────────────────────────┐
│                        FastAPI Backend (Port 8001)                    │
│                                                                       │
│   ┌─────────────────────────────────────────────────────────────┐    │
│   │                  LangGraph Agent Pipeline                    │    │
│   │  Monitor → Research → Enrichment → Synthesis → [HiTL] → Fix │    │
│   └─────────────────────────────────────────────────────────────┘    │
│                                                                       │
│   ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│   │  Routers:    │  │  SQLite DB   │  │  Qdrant (local disk)     │  │
│   │  /incidents  │  │  (persist    │  │  • past_incidents        │  │
│   │  /brain      │  │   incidents) │  │  • knowledge_brain       │  │
│   │  /analytics  │  └──────────────┘  └──────────────────────────┘  │
│   │  /integrations│                                                   │
│   └──────────────┘                                                    │
└──────────────────────────────────────────────────────────────────────┘
```

### Core Stack
| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Framer Motion |
| Backend | FastAPI (Python 3.10+), Uvicorn |
| AI Orchestration | LangGraph StateGraph + MemorySaver checkpointer |
| LLM | Google Gemini 2.5 Flash (via `langchain-google-genai`) |
| Embeddings | Google `text-embedding-004` (falls back to deterministic dummy) |
| Vector DB | Qdrant (local disk-based, zero infrastructure required) |
| Persistence | SQLite via `aiosqlite` (incidents survive server restarts) |
| Fonts | Space Grotesk · Inter · JetBrains Mono (Google Fonts) |

---

## 🤖 AI Agent Pipeline

```
Alert In ──► Monitor ──► Research ──► Enrichment ──► Synthesis
                                                          │
                                             [INTERRUPT: Human Approval Gate]
                                                          │
                                              Approve?  ──►  SRE Executor ──► Done ✓
                                              Reject?   ──►  Incident Skipped   ✗
```

| Agent | Role | Powered By |
|-------|------|-----------|
| **Supervisor** | Orchestrates the entire pipeline | LangGraph StateGraph |
| **Research** | Searches past incidents + knowledge brain | Qdrant + Gemini Embeddings |
| **Enrichment** | Fetches related GitHub issues | GitHub REST API |
| **Synthesis** | Generates RCA + fix plan + confidence + risk | Gemini 2.5 Flash |
| **SRE Executor** | Applies approved fix, verifies health | (Simulated kubectl/k8s) |

---

## 🖥 Frontend Pages

| Page | URL | Description |
|------|-----|-------------|
| Landing | `/` | Marketing homepage with animated live demo terminal |
| Dashboard | `/dashboard` | Incident list, KPI cards, AI team status, incident simulator |
| Incident Detail | `/incidents/[id]` | Live pipeline progress, approval gate, RCA, timeline |
| Analytics | `/analytics` | MTTR, resolution rates, service breakdown, agent performance |
| Knowledge Brain | `/brain` | Ingest runbooks / docs / URLs / PDFs into the AI knowledge base |
| AI Agents | `/agents` | Detailed agent cards, pipeline explainer, approval gate explainer |
| Integrations | `/integrations` | Slack, GitHub, PagerDuty status + Slack test message |

---

## 🔌 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Backend health check |
| `GET` | `/api/v1/system/status` | Full system status (Gemini, Qdrant, incidents, agents) |
| `GET` | `/api/v1/incidents` | List all incidents |
| `GET` | `/api/v1/incidents/{id}` | Get a specific incident |
| `POST` | `/api/v1/incidents/trigger` | Trigger a new incident workflow |
| `POST` | `/api/v1/incidents/{id}/approve` | Approve or reject the AI's proposed action |
| `GET` | `/api/v1/incidents/{id}/stream` | SSE stream for real-time incident updates |
| `GET` | `/api/v1/analytics` | Aggregated analytics metrics |
| `POST` | `/api/v1/brain/ingest/text` | Ingest text/runbook into Knowledge Brain |
| `POST` | `/api/v1/brain/ingest/url` | Crawl URL and ingest into Knowledge Brain |
| `POST` | `/api/v1/brain/ingest/file` | Upload PDF/Markdown into Knowledge Brain |
| `GET` | `/api/v1/brain/documents` | List all Knowledge Brain documents |
| `DELETE` | `/api/v1/brain/documents/{id}` | Delete a document from Knowledge Brain |
| `GET` | `/api/v1/integrations/status` | Check Slack/GitHub/PagerDuty config |
| `POST` | `/api/v1/integrations/slack/test` | Send a Slack test message |

Interactive docs: http://localhost:8001/docs

---

## ⚙ Prerequisites

- **Python 3.10+**
- **Node.js 18+** and **npm**
- **Google Gemini API Key** (optional — falls back to rule-based mode without it)

---

## 🚀 Quick Start

### 1. Backend

```bash
cd backend

# Create and activate virtual environment
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment (copy and edit)
# Add your GEMINI_API_KEY to backend/.env
# The file already exists with placeholder values

# Start the backend
uvicorn src.main:app --reload --port 8001
```

### 2. Frontend

```bash
cd frontend

npm install
npm run dev
```

Visit **http://localhost:3000** to open CompanyOS.

---

## 🔑 Environment Variables

### `backend/.env`

```env
# Required for full AI-powered RCA (without this, rule-based fallback is used)
GEMINI_API_KEY=your-google-gemini-api-key

# Qdrant — leave as-is for local disk mode (no external service needed)
USE_LOCAL_QDRANT=True
QDRANT_URL=http://localhost:6333

# Optional — enables Slack notifications
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK

# Optional — enables GitHub issue enrichment
GITHUB_TOKEN=ghp_your_token
GITHUB_ORG=your-github-org

# Optional — enables PagerDuty sync
PAGERDUTY_KEY=your-pagerduty-api-key
```

### `frontend/.env.local`

```env
NEXT_PUBLIC_API_URL=http://localhost:8001
```

---

## 🧠 Knowledge Brain

The Knowledge Brain is a vector-searchable repository of your team's institutional knowledge. Feed it:
- **Runbooks** — standard operating procedures for common failure modes
- **Post-mortems** — past incident analyses and lessons learned
- **Architecture docs** — system diagrams and service descriptions
- **URLs** — documentation pages, blog posts, vendor runbooks
- **PDFs / Markdown files** — any text document

Every time an incident fires, the Research Agent searches both the Knowledge Brain AND historical incidents using semantic similarity (not keyword matching), giving the Synthesis Agent richer context for more accurate diagnosis.

---

## 📊 How Incidents Work

1. **Trigger** — Fire a simulated incident from the Dashboard (or integrate your monitoring system)
2. **Monitor** — Alert is parsed and severity is classified
3. **Research** — AI searches past incidents and knowledge base for similar patterns
4. **Enrichment** — (Optional) Fetches related GitHub issues
5. **Synthesis** — Gemini 2.5 Flash generates a full Root Cause Analysis + Remediation Plan
6. **Approval Gate** — The AI presents its plan and waits for your explicit OK
7. **Execute** — Once approved, the SRE Executor applies the fix and verifies recovery
8. **Close** — Incident is logged, timeline recorded, team notified via Slack

---

## 🔒 Human-in-the-Loop Design

**No changes are ever made without explicit operator approval.** The LangGraph graph uses `interrupt_before=["action_node"]` to halt execution at the approval gate. The fix is only applied after you call `POST /api/v1/incidents/{id}/approve` with `{"approved": true}`.

If you reject, the incident is marked as `rejected` and no changes are made to your infrastructure.

---

## 📁 Project Structure

```
companyOS/
├── backend/
│   ├── src/
│   │   ├── main.py              # FastAPI app + incident endpoints + SSE
│   │   ├── config.py            # Pydantic settings (reads from .env)
│   │   ├── agents/
│   │   │   └── incident_agent.py # LangGraph 5-node workflow
│   │   ├── database/
│   │   │   └── vector_db.py     # Qdrant dual-collection manager
│   │   └── routers/
│   │       ├── analytics.py     # Metrics & reporting
│   │       ├── brain.py         # Knowledge Brain ingestion API
│   │       └── integrations.py  # Slack, GitHub, PagerDuty
│   ├── requirements.txt
│   └── .env                     # Your secrets (git-ignored)
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── page.tsx         # Landing page
│       │   ├── dashboard/       # Incident dashboard
│       │   ├── incidents/[id]/  # Incident detail + approval
│       │   ├── analytics/       # Metrics dashboard
│       │   ├── brain/           # Knowledge Brain UI
│       │   ├── agents/          # AI agent detail page
│       │   └── integrations/    # Integration management
│       ├── components/
│       │   └── NavBar.tsx       # Global navigation
│       └── utils/
│           └── api.ts           # Typed API client
├── concept_doc/                 # Architecture diagrams
├── PHASES.md                    # Development roadmap
└── README.md                    # This file
```

---

## 🤝 Contributing

See `PHASES.md` for the current project state, what's done, and what's next.
