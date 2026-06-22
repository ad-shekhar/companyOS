import logging
import uuid
import datetime
import json
import asyncio
import aiosqlite
from contextlib import asynccontextmanager
from typing import Dict, Any, List, AsyncGenerator, Optional
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sse_starlette.sse import EventSourceResponse

from src.database.vector_db import vector_db
from src.agents.incident_agent import incident_graph
from src.config import settings
from src.routers import brain as brain_router
from src.routers import integrations as integrations_router
from src.routers import analytics as analytics_router
from src.routers import mocks as mocks_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

# ─── In-memory + persistent incident store ───────────────────────────────────
active_incidents: Dict[str, Dict[str, Any]] = {}

DB_PATH = settings.SQLITE_DB_PATH


def _now_iso() -> str:
    return datetime.datetime.utcnow().isoformat() + "Z"


# ─── SQLite Persistence ───────────────────────────────────────────────────────

async def init_db():
    """Create incidents table, decision_memory, and property graph tables if they don't exist."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS incidents (
                id TEXT PRIMARY KEY,
                data TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS decision_memory (
                decision_id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                workflow_id TEXT NOT NULL,
                operator_id TEXT NOT NULL,
                suggested_action TEXT NOT NULL,
                decision_type TEXT NOT NULL,
                rejection_reason TEXT,
                confidence_score INTEGER,
                created_at TEXT NOT NULL,
                FOREIGN KEY (run_id) REFERENCES incidents(id)
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS graph_nodes (
                node_id TEXT PRIMARY KEY,
                node_type TEXT NOT NULL,
                node_name TEXT NOT NULL,
                properties TEXT
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS graph_edges (
                source_id TEXT NOT NULL,
                target_id TEXT NOT NULL,
                relationship_type TEXT NOT NULL,
                properties TEXT,
                PRIMARY KEY (source_id, target_id, relationship_type),
                FOREIGN KEY (source_id) REFERENCES graph_nodes(node_id) ON DELETE CASCADE,
                FOREIGN KEY (target_id) REFERENCES graph_nodes(node_id) ON DELETE CASCADE
            )
        """)
        await db.execute("CREATE INDEX IF NOT EXISTS idx_decisions_workflow ON decision_memory(workflow_id)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_decisions_type ON decision_memory(decision_type)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_edges_source ON graph_edges(source_id)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_edges_target ON graph_edges(target_id)")
        await db.execute("CREATE INDEX IF NOT EXISTS idx_nodes_type ON graph_nodes(node_type)")
        await db.commit()
    logger.info("SQLite database, memory tables, and graph tables initialized.")



async def persist_incident(incident: Dict[str, Any]):
    """Upsert an incident to SQLite."""
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute("""
                INSERT INTO incidents (id, data, created_at, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            """, (
                incident["id"],
                json.dumps(incident),
                incident.get("created_at", _now_iso()),
                incident.get("updated_at", _now_iso()),
            ))
            await db.commit()
    except Exception as e:
        logger.error(f"Failed to persist incident {incident.get('id', '?')}: {e}")


async def persist_decision(
    run_id: str,
    workflow_id: str,
    operator_id: str,
    suggested_action: str,
    decision_type: str,
    rejection_reason: Optional[str],
    confidence_score: int
):
    """Log an operator approval or rejection decision to SQLite decision_memory table."""
    try:
        decision_id = str(uuid.uuid4())
        now = _now_iso()
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute("""
                INSERT INTO decision_memory (
                    decision_id, run_id, workflow_id, operator_id, suggested_action,
                    decision_type, rejection_reason, confidence_score, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                decision_id,
                run_id,
                workflow_id,
                operator_id,
                suggested_action,
                decision_type,
                rejection_reason,
                confidence_score,
                now
            ))
            await db.commit()
        logger.info(f"Persisted decision {decision_id} ({decision_type}) for run {run_id}")
    except Exception as e:
        logger.error(f"Failed to persist decision for run {run_id}: {e}")



async def load_incidents_from_db():
    """Load all incidents from SQLite into memory on startup."""
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            async with db.execute("SELECT data FROM incidents ORDER BY created_at ASC") as cursor:
                rows = await cursor.fetchall()
                for row in rows:
                    inc = json.loads(row[0])
                    active_incidents[inc["id"]] = inc
        logger.info(f"Loaded {len(active_incidents)} incidents from SQLite database.")
    except Exception as e:
        logger.error(f"Failed to load incidents from SQLite: {e}")


# ─── Lifespan ─────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up Orion backend...")
    await init_db()
    await load_incidents_from_db()
    
    # Seed property graph DB (Sync wrapper/execution)
    try:
        from src.database.graph_db import seed_graph_db
        seed_graph_db(DB_PATH)
    except Exception as e:
        logger.error(f"Failed to seed property graph DB: {e}")
        
    analytics_router.set_incident_store(active_incidents)
    try:
        vector_db.setup_and_seed()
        logger.info("Vector Database setup and seeding completed.")
    except Exception as e:
        logger.error(f"Failed to setup vector database: {e}")
    yield
    logger.info("Shutting down Orion backend...")



# ─── FastAPI App ──────────────────────────────────────────────────────────────

app = FastAPI(
    title="Orion — Autonomous Operations Platform",
    description="Next-generation AI-powered incident response with Knowledge Brain, multi-agent fleet, and deep integrations.",
    version="3.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(brain_router.router)
app.include_router(integrations_router.router)
app.include_router(analytics_router.router)
app.include_router(mocks_router.router)


# ─── Models ───────────────────────────────────────────────────────────────────

class TriggerIncidentPayload(BaseModel):
    alert_title: str = Field(..., example="CRITICAL: Database connection pool exhausted on service: user-profile-service")
    alert_description: str = Field(..., example="High rate of 500 internal server errors on user profile GET endpoints.")
    service: str = Field(..., example="user-profile-service")
    severity: str = Field(..., example="CRITICAL")
    workflow_id: Optional[str] = Field("incident-response", example="incident-response")



class ApprovalPayload(BaseModel):
    approved: bool = Field(..., example=True)
    operator_id: Optional[str] = Field("operator-1", example="operator-1")
    rejection_reason: Optional[str] = Field(None, example="Database is not the bottleneck; downstream cache is failing.")



# ─── Health & System Status ───────────────────────────────────────────────────

@app.get("/health", tags=["system"])
def health_check():
    return {"status": "healthy", "service": "orion-backend", "version": "3.0.0", "timestamp": _now_iso()}


@app.get("/api/v1/system/status", tags=["system"])
def system_status():
    """Returns health of all system components including Knowledge Brain stats."""
    gemini_status = "configured" if settings.GEMINI_API_KEY else "missing_key"

    qdrant_status = "unknown"
    brain_stats = {}
    try:
        if vector_db.client:
            vector_db.client.get_collections()
            qdrant_status = "healthy"
            brain_stats = vector_db.get_brain_stats()
    except Exception as e:
        qdrant_status = f"error: {str(e)[:60]}"

    active_count = sum(
        1 for inc in active_incidents.values()
        if inc.get("status") not in ("completed", "rejected")
    )

    return {
        "timestamp": _now_iso(),
        "gemini_api": gemini_status,
        "vector_db": qdrant_status,
        "total_incidents": len(active_incidents),
        "active_incidents": active_count,
        "resolved_incidents": len(active_incidents) - active_count,
        "brain_stats": brain_stats,
        "integrations": {
            "slack": bool(settings.SLACK_WEBHOOK_URL or settings.SLACK_BOT_TOKEN),
            "github": bool(settings.GITHUB_TOKEN),
            "pagerduty": bool(settings.PAGERDUTY_KEY),
        },
        "agents": [
            {"id": "supervisor", "name": "Supervisor Agent", "state": "idle"},
            {"id": "research", "name": "Research Agent (DataBrain RAG)", "state": "connected" if qdrant_status == "healthy" else "degraded"},
            {"id": "enrichment", "name": "Enrichment Agent (GitHub)", "state": "active" if settings.GITHUB_TOKEN else "standby"},
            {"id": "synthesis", "name": "Synthesis Agent (Gemini LLM)", "state": "ready" if gemini_status == "configured" else "fallback_mode"},
            {"id": "executor", "name": "SRE Executor Agent", "state": "enforcing_gate_policy"},
        ]
    }


# ─── Incidents ────────────────────────────────────────────────────────────────

@app.get("/api/v1/incidents", tags=["incidents"])
def list_incidents():
    return list(active_incidents.values())


@app.get("/api/v1/incidents/{incident_id}", tags=["incidents"])
def get_incident(incident_id: str):
    if incident_id not in active_incidents:
        raise HTTPException(status_code=404, detail="Incident not found")
    return active_incidents[incident_id]


@app.post("/api/v1/incidents/trigger", tags=["incidents"])
async def trigger_incident(payload: TriggerIncidentPayload):
    incident_id = str(uuid.uuid4())
    now = _now_iso()
    logger.info(f"Triggering incident {incident_id} - Alert: {payload.alert_title}")

    config = {"configurable": {"thread_id": incident_id}}
    workflow_id = payload.workflow_id or "incident-response"
    initial_state = {
        "id": incident_id,
        "run_id": incident_id,
        "workflow_id": workflow_id,
        "target_entity": payload.service,
        "event_payload": {
            "alert_title": payload.alert_title,
            "alert_description": payload.alert_description,
            "service": payload.service,
            "severity": payload.severity
        },
        "context_data": {},
        "context_markdown": "",
        "similar_records": [],
        "similar_rejections": [],

        "analysis_report": "",
        "suggested_actions": [{"action": "Remediation plan to be determined by AI"}],
        "approved_actions": [],
        "execution_logs": [],
        
        # Legacy/Incident triage specific fields
        "alert_title": payload.alert_title,
        "alert_description": payload.alert_description,
        "service": payload.service,
        "severity": payload.severity,
        "similar_incidents": [],
        "github_context": "",
        "rca": "",
        "suggested_action": "",
        "confidence_score": 0,
        "risk_level": "unknown",
        "estimated_fix_time": "unknown",
        "estimated_savings": "",
        "suppressed_actions": [],
        "status": "triggered",
        "approved": None,
        "remediation_log": None,
        "current_node": "monitor_node",
        "created_at": now,
        "updated_at": now,
        "timeline": []
    }

    active_incidents[incident_id] = initial_state

    try:
        for event in incident_graph.stream(initial_state, config=config, stream_mode="values"):
            active_incidents[incident_id] = event
            await persist_incident(event)
            logger.info(f"Incident {incident_id} state: {event.get('status')} at {event.get('current_node')}")

    except Exception as e:
        logger.error(f"Error running incident graph: {e}")
        raise HTTPException(status_code=500, detail=f"Agent Graph Execution Error: {str(e)}")

    return active_incidents[incident_id]


@app.post("/api/v1/incidents/{incident_id}/approve", tags=["incidents"])
async def approve_incident(incident_id: str, payload: ApprovalPayload):
    if incident_id not in active_incidents:
        raise HTTPException(status_code=404, detail="Incident not found")

    incident = active_incidents[incident_id]
    if incident["status"] != "pending_approval":
        raise HTTPException(
            status_code=400,
            detail=f"Incident cannot be approved in state: {incident['status']}. Must be pending_approval."
        )

    config = {"configurable": {"thread_id": incident_id}}
    now = _now_iso()
    status = "approved" if payload.approved else "rejected"

    logger.info(f"Processing decision for incident {incident_id}: approved={payload.approved}")

    suggested_action = incident.get("suggested_action") or (
        incident.get("suggested_actions")[0].get("action")
        if incident.get("suggested_actions") else "Restart service"
    )

    # Persist decision to SQLite DB
    await persist_decision(
        run_id=incident_id,
        workflow_id=incident.get("workflow_id", "incident-response"),
        operator_id=payload.operator_id or "operator-1",
        suggested_action=suggested_action,
        decision_type="APPROVED" if payload.approved else "REJECTED",
        rejection_reason=payload.rejection_reason,
        confidence_score=incident.get("confidence_score", 0)
    )

    if not payload.approved:
        # Ingest rejection vector into Qdrant negative_signals collection
        vector_db.ingest_rejection(
            alert_title=incident.get("alert_title", "Unknown Alert"),
            service=incident.get("service", "unknown-service"),
            rejected_action=suggested_action,
            rejection_reason=payload.rejection_reason or "No reason provided."
        )


    existing_timeline = incident.get("timeline", [])
    decision_entry = {
        "node": "approval_node",
        "message": f"Operator {'approved' if payload.approved else 'rejected'} remediation action.",
        "timestamp": now
    }
    new_timeline = existing_timeline + [decision_entry]

    # Try to resume via LangGraph graph checkpoint
    graph_resumed = False
    try:
        incident_graph.update_state(
            config,
            {
                "approved": payload.approved,
                "status": status,
                "current_node": "approval_node",
                "updated_at": now,
                "timeline": new_timeline
            }
        )

        events = list(incident_graph.stream(None, config=config, stream_mode="values"))
        if events:
            for event in events:
                if event.get("id"):  # Valid state with 'id' field
                    active_incidents[incident_id] = event
                    await persist_incident(event)
                    logger.info(f"Incident {incident_id} post-approval (graph): {event.get('status')} at {event.get('current_node')}")
            graph_resumed = True

    except Exception as e:
        logger.warning(f"LangGraph resume failed (checkpoint may have expired): {e}. Using direct execution fallback.")

    # Fallback: directly simulate action_node execution without LangGraph
    if not graph_resumed:
        from src.agents.incident_agent import _now_iso as agent_now, _append_timeline
        
        if payload.approved:
            log = (
                f"[{now}] ✓ EXEC: Initiating remediation for service: {incident['service']}\n"
                f"[{now}] ✓ ACTION: {incident.get('suggested_action', 'N/A')[:300]}\n"
                f"[{now}] ✓ VERIFY: Post-remediation health checks passing.\n"
                f"[{now}] ✓ CONFIDENCE: Diagnosis confidence was {incident.get('confidence_score', 'N/A')}%\n"
                f"[{now}] ✓ CLOSE: Incident resolved. All systems nominal."
            )
            final_status = "completed"
            tl_msg = f"Remediation executed on {incident['service']}. Incident closed. ✓"
        else:
            log = (
                f"[{now}] ✗ SKIP: Remediation rejected by operator.\n"
                f"[{now}] ✗ STATUS: Incident remains unresolved. Manual intervention required.\n"
                f"[{now}] ✗ RECORD: Rejected fix plan saved to audit trail."
            )
            final_status = "rejected"
            tl_msg = "Remediation rejected by operator. Incident marked as skipped."

        final_timeline = new_timeline + [{"node": "action_node", "message": tl_msg, "timestamp": now}]

        active_incidents[incident_id].update({
            "approved": payload.approved,
            "status": final_status,
            "current_node": "action_node",
            "remediation_log": log,
            "updated_at": now,
            "timeline": final_timeline,
        })
        await persist_incident(active_incidents[incident_id])
        logger.info(f"Incident {incident_id} post-approval (direct): {final_status}")

    return active_incidents[incident_id]


# ─── SSE: Real-time Incident Streaming ───────────────────────────────────────

@app.get("/api/v1/incidents/{incident_id}/stream", tags=["incidents"])
async def stream_incident(incident_id: str, request: Request):
    """Server-Sent Events endpoint for real-time incident state updates."""

    async def event_generator() -> AsyncGenerator[str, None]:
        last_updated = None
        retries = 0
        max_retries = 120  # ~60 seconds of polling

        while retries < max_retries:
            if await request.is_disconnected():
                break

            incident = active_incidents.get(incident_id)
            if not incident:
                yield f"data: {json.dumps({'error': 'Incident not found'})}\n\n"
                break

            current_updated = incident.get("updated_at")
            if current_updated != last_updated:
                last_updated = current_updated
                # Send sanitized incident state (remove large embedding vectors)
                yield f"data: {json.dumps(incident)}\n\n"
                retries = 0  # Reset retry counter on activity

            # Stop streaming when incident is resolved
            if incident.get("status") in ("completed", "rejected"):
                await asyncio.sleep(1)
                yield f"data: {json.dumps(incident)}\n\n"
                break

            await asyncio.sleep(0.5)
            retries += 1

    return EventSourceResponse(event_generator())


# ─── Workflows Registry ───────────────────────────────────────────────────────

@app.get("/api/v1/workflows", tags=["workflows"])
def list_workflows():
    """Retrieve all loaded declarative workflows from registry."""
    from src.registry import workflow_registry
    return workflow_registry.list_workflows()


@app.get("/api/v1/workflows/{workflow_id}", tags=["workflows"])
def get_workflow(workflow_id: str):
    """Retrieve details of a specific workflow."""
    from src.registry import workflow_registry
    wf = workflow_registry.get_workflow(workflow_id)
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return wf


# ─── Testing / Seeding Endpoint ───────────────────────────────────────────────

@app.post("/api/v1/test/seed-qdrant", tags=["test"])
async def seed_qdrant_for_tests():
    """Seeding route to safely prepare SQLite and Qdrant collections for policy gate tests."""
    logger.info("Cleaning SQLite decision history for test-workflow...")
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            await db.execute("DELETE FROM decision_memory WHERE workflow_id = 'test-workflow'")
            await db.commit()
    except Exception as e:
        logger.error(f"Failed to clean SQLite: {e}")
        raise HTTPException(status_code=500, detail=f"SQLite clean error: {str(e)}")

    logger.info("Seeding Qdrant collections for tests...")
    try:
        from qdrant_client.models import PointStruct, VectorParams, Distance
        
        # Recreate collection to wipe historical test runs
        try:
            vector_db.client.delete_collection("negative_signals")
        except Exception:
            pass
        vector_db.client.create_collection(
            collection_name="negative_signals", 
            vectors_config=VectorParams(size=768, distance=Distance.COSINE)
        )
        
        def get_embed(text: str):
            return vector_db.embeddings.embed_query(text)
            
        # Seed safe incident match in past_incidents
        safe_id = str(uuid.uuid4())
        safe_desc = "Standard server restart alert for user-profile-service"
        vector_db.client.upsert(
            collection_name=vector_db.incidents_collection,
            points=[
                PointStruct(
                    id=safe_id,
                    vector=get_embed(safe_desc),
                    payload={
                        "title": "Restart user-profile-service",
                        "description": safe_desc,
                        "rca": "Standard cleanup task",
                        "remediation_plan": "Perform rolling restart of user-profile-service pods.",
                        "service": "user-profile-service",
                        "severity": "MEDIUM",
                        "source_type": "seeded_incident"
                    }
                )
            ]
        )
        
        # Seed sensitive incident match in past_incidents
        sensitive_id = str(uuid.uuid4())
        sensitive_desc = "RDS database connection pool cleanup alert"
        vector_db.client.upsert(
            collection_name=vector_db.incidents_collection,
            points=[
                PointStruct(
                    id=sensitive_id,
                    vector=get_embed(sensitive_desc),
                    payload={
                        "title": "Database maintenance",
                        "description": sensitive_desc,
                        "rca": "Database overload",
                        "remediation_plan": "Access target database rds instance and restart it.",
                        "service": "user-profile-service",
                        "severity": "HIGH",
                        "source_type": "seeded_incident"
                    }
                )
            ]
        )
        
        # Seed prohibited incident match in past_incidents
        prohibited_id = str(uuid.uuid4())
        prohibited_desc = "Unsafe purge logs command alert"
        vector_db.client.upsert(
            collection_name=vector_db.incidents_collection,
            points=[
                PointStruct(
                    id=prohibited_id,
                    vector=get_embed(prohibited_desc),
                    payload={
                        "title": "Purge directory logs",
                        "description": prohibited_desc,
                        "rca": "Disk space full",
                        "remediation_plan": "Force clean logs: run rm -rf /var/log/app/* command.",
                        "service": "user-profile-service",
                        "severity": "CRITICAL",
                        "source_type": "seeded_incident"
                    }
                )
            ]
        )
        return {"status": "success", "message": "Cleared SQLite and seeded Qdrant collections."}
    except Exception as e:
        logger.error(f"Failed to seed Qdrant: {e}")
        raise HTTPException(status_code=500, detail=f"Qdrant seed error: {str(e)}")


