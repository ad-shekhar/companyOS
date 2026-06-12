# CompanyOS Development Phases & Strategic Roadmap

This document outlines the six evolutionary phases of CompanyOS. It details the completed tasks from the Proof of Concept and sets the course toward a world-class AI-native enterprise operating system.

---

```mermaid
gantt
    title CompanyOS Multi-Phase Evolutionary Plan
    dateFormat  YYYY-MM
    section Core Infrastructure
    Phase 1: Current CompanyOS POC           :done,    p1, 2026-01, 2026-05
    Phase 2: Workflow & Connector Hub        :active,  p2, 2026-06, 2026-12
    Phase 3: Operational Knowledge Graph     :         p3, 2027-01, 2027-06
    section Distributed Systems
    Phase 4: Multi-Agent Runtime             :         p4, 2027-07, 2027-12
    Phase 5: Org Intelligence Layer         :         p5, 2028-01, 2028-06
    Phase 6: Enterprise Operating System     :         p6, 2028-07, 2029-12
```

---

## 📍 Phase 1: Current CompanyOS POC (Completed)
*The foundation is built: validation of a 5-step agentic graph executing incident response under a strict Human-in-the-Loop policy.*

### 🛠️ What Exists & Why It Was Correct to Start Here
1. **Linear State Graph**: LangGraph orchestrator (`incident_agent.py`) coordinates the flow (Monitor $\to$ Research $\to$ Enrichment $\to$ Synthesis $\to$ Human Gate $\to$ SRE Executor). This model restricts model freedom, ensuring repeatable, predictable runs.
2. **Dual-Brain RAG**: Searching both `knowledge_brain` (runbooks) and `past_incidents` (historic fixes) in Qdrant gives the model both prescriptive guidelines and precedent-based heuristics.
3. **Interrupt-Before Checkpointers**: Natively blocking on the `action_node` using LangGraph's `MemorySaver` guarantees infrastructure actions are strictly gated by human approval.
4. **Decoupled Architecture**: Next.js dashboard + FastAPI backend with SSE streaming guarantees real-time operational dashboard updates without blocking agent logic.

### ✅ Completed Milestones
*   Scaffolded Next.js and Tailwind CSS frontend using Space Grotesk, Inter, and JetBrains Mono.
*   Scaffolded FastAPI backend with SQLite persistence for incidents.
*   Configured disk-based local Qdrant collections.
*   Integrated GitHub Issue Enrichment and Slack notification webhooks.
*   Constructed the pre-built incident simulator (OOM, Redis limit, Cert expiry).

---

## 🚀 Phase 2: Workflow Platform & Universal Connector Hub (Current)
*Evolving SRE Incident Response into a generic workflow runner, supported by a standardized connector architecture for core engineering tools.*

### 🎯 Goals
*   Build a **Universal Connector Hub** to pull diagnostic context from GitHub (PRs/commits), Jira (support tickets), Slack (ops channel history), and Datadog/Prometheus (snapshots).
*   Provide a local Mock API Gateway for all connectors to enable free, zero-cost developer setups.
*   Generalize the graph context payload to support non-incident schemas (SecOps, Customer Escalation, Cost Optimization).
*   Integrate production-grade identity, RBAC, and credentials management.

### 🏗️ Architectural Additions
*   **Universal Connector Hub (`backend/src/connectors/`)**: Abstract class registry defining connection properties and telemetry fetchers.
*   **Local Mock Ingestion Layer (`backend/src/mocks/`)**: Standardized FastAPI endpoints that return pre-populated mocks of GitHub, Jira, and Datadog payloads.
*   **Workflow Schema Registry**: Define workflows in JSON/YAML configuration files mapping alert sources to custom graphs.

### ⬜ In Progress & Next Steps
- [ ] Build the connector interface base classes (`BaseConnector`).
- [ ] Implement local mock gateways for Jira and Datadog API payloads.
- [ ] Implement abstract `WorkflowState` to handle general payload structures.
- [ ] Migrate local filesystem Qdrant database to managed Qdrant Cloud.
- [ ] Containerize backend, frontend, and local utilities using Docker.
- [ ] Set up Auth0/Clerk authorization layer to gate operator approvals.

---

## 🧠 Phase 3: Operational Knowledge Graph & GraphRAG
*Transitioning from flat vector searches to a relational system topology mapping.*

### 🎯 Goals
*   Construct an Operational Knowledge Graph linking Services, API Endpoints, Developers, Git Commits, Jira Issues, Slack Conversations, and Actions.
*   Enable GraphRAG context retrieval (traversing entity relationships in combination with vector similarity).
*   Automate ingestion of post-mortems and operator rejection comments back into the graph.

### 🏗️ Architectural Additions
*   **Graph Mapping Schema**: Node-edge schema definition matching relational incident linkages.
*   **SQLite Relational Graph/Graph DB Layer**: Run a local graph db (Memgraph/Neo4j) or implement relation-mapping helper tables in SQLite.
*   **Negative Feedback Loop Handler**: Captures operator rejection reasons to dynamically add constraints to the graph retrieval queries.

---

## 🤖 Phase 4: CompanyOS Multi-Agent Runtime
*Decoupling agents into independent, event-driven microservices that collaborate asynchronously.*

### 🎯 Goals
*   Enable independent agent scaling and task discovery.
*   Define a generic agent-to-agent communication protocol (CompanyOS Agent Protocol).

### 🏗️ Architectural Additions
*   **Message Broker (RabbitMQ/Redis)**: Powers asynchronous agent message passing.
*   **Agent Directory Service**: Serves as a registration discovery service where agents lookup other agents' capabilities.
*   **Distributed State Managers**: Shared key-value workspace storage.

---

## 📊 Phase 5: CompanyOS Organizational Intelligence Layer
*Moving from reactive workflow run execution to predictive operations and systemic analytics.*

### 🎯 Goals
*   Predict system anomalies and schedule mitigation runs before thresholds alert.
*   Cross-correlate alerts across different workflows (e.g., matching a deployment rollout to a latency spike and billing increase).

### 🏗️ Architectural Additions
*   **Correlation & Synthesis Service**: Runs automated offline batch jobs to find hidden operational patterns.
*   **Runbook Synthesis Agent**: Dynamically writes runbooks for newly discovered failure modes.

---

## 🌐 Phase 6: CompanyOS Enterprise Operating System
*The final vision: a fully coordinated enterprise environment where agents, tools, and human operators collaborate securely across all departments.*

### 🎯 Goals
*   Provide a single natural language management plane for corporate policies, code changes, and operations.
*   Guarantee total security and audit compliance using cryptographically signed transaction ledgers.

### 🏗️ Architectural Additions
*   **Unified Reasoning Core**: Multi-modal orchestration model coordinating agent swarms.
*   **Immutable Operations Ledger**: Cryptographically logs every system action and operator sign-off.
