# CompanyOS

CompanyOS is an automated incident response platform featuring a human-in-the-loop agentic workflow. It uses an AI-powered agent to evaluate incoming incidents, retrieve similar past issues using vector search, propose root cause analyses (RCA), and suggest remediation steps for human approval.

## Architecture Overview

The system is composed of three main parts:
- **Backend (FastAPI)**: A Python-based REST API serving the core agent logic.
- **Agentic Workflow (LangGraph/LangChain)**: An AI agent designed to handle automated incident processing and wait for human validation before taking further action.
- **Frontend (Next.js)**: A modern web application for operators to visualize incidents, review agent-proposed actions, and approve/reject them.
- **Vector Database (Qdrant)**: Stores and retrieves past incidents for augmented generation (RAG) to provide contextual insights to the agent.

See the `concept_doc` folder for architecture diagrams and blueprints.

## Prerequisites

- **Python 3.10+**
- **Node.js 18+**
- **npm** or **yarn**

## Setup & Run

### Backend

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv .venv
   # Windows:
   .venv\Scripts\activate
   # macOS/Linux:
   source .venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Set up environment variables (create a `.env` file based on any needed API keys, like Google Gemini/OpenAI if configured).
5. Run the backend development server:
   ```bash
   uvicorn src.main:app --reload
   ```

### Frontend

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the frontend development server:
   ```bash
   npm run dev
   ```

## API Endpoints

- `GET /health` - Health check.
- `GET /api/v1/incidents` - List all active incidents.
- `GET /api/v1/incidents/{id}` - Get a specific incident's details.
- `POST /api/v1/incidents/trigger` - Trigger a new incident workflow.
- `POST /api/v1/incidents/{id}/approve` - Approve or reject the agent's proposed action.

## Contributing

See `PHASES.md` for the current project state and next steps.
