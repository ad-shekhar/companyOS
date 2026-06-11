import logging
import uuid
import datetime
from contextlib import asynccontextmanager
from typing import Dict, Any, List
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src.database.vector_db import vector_db
from src.agents.incident_agent import incident_graph
from src.config import settings

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

# In-memory store for tracking active incidents
active_incidents: Dict[str, Dict[str, Any]] = {}

def _now_iso() -> str:
    return datetime.datetime.utcnow().isoformat() + "Z"

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up CompanyOS backend...")
    try:
        vector_db.setup_and_seed()
        logger.info("Vector Database setup and seeding completed.")
    except Exception as e:
        logger.error(f"Failed to seed vector database: {e}")
    yield
    logger.info("Shutting down CompanyOS backend...")

app = FastAPI(
    title="CompanyOS Agentic Incident Response API",
    description="Backend service for automated incident response with human-in-the-loop validation.",
    version="2.0.0",
    lifespan=lifespan
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For POC simplicity; restrict to specific domains in prod
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Models ---
class TriggerIncidentPayload(BaseModel):
    alert_title: str = Field(..., json_schema_extra={"example": "CRITICAL: Database connection pool exhausted on service: user-profile-service"})
    alert_description: str = Field(..., json_schema_extra={"example": "High rate of 500 internal server errors on user profile GET endpoints. Max pool size (100) exceeded."})
    service: str = Field(..., json_schema_extra={"example": "user-profile-service"})
    severity: str = Field(..., json_schema_extra={"example": "CRITICAL"})

class ApprovalPayload(BaseModel):
    approved: bool = Field(..., json_schema_extra={"example": True})


# --- Health & System Status ---

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "companyos-backend", "timestamp": _now_iso()}

@app.get("/api/v1/system/status")
def system_status():
    """Returns health of all system components: LLM, Vector DB, and active agent count."""
    gemini_status = "configured" if settings.GEMINI_API_KEY else "missing_key"
    
    qdrant_status = "unknown"
    try:
        if vector_db.client:
            vector_db.client.get_collections()
            qdrant_status = "healthy"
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
        "agents": [
            {"id": "supervisor", "name": "Supervisor Agent", "state": "idle"},
            {"id": "research", "name": "Research Agent (DataBrain RAG)", "state": "connected" if qdrant_status == "healthy" else "degraded"},
            {"id": "executor", "name": "Action Executioner (SRE Agent)", "state": "enforcing_gate_policy"},
        ]
    }


# --- Incidents ---

@app.get("/api/v1/incidents")
def list_incidents():
    return list(active_incidents.values())

@app.get("/api/v1/incidents/{incident_id}")
def get_incident(incident_id: str):
    if incident_id not in active_incidents:
        raise HTTPException(status_code=404, detail="Incident not found")
    return active_incidents[incident_id]

@app.post("/api/v1/incidents/trigger")
def trigger_incident(payload: TriggerIncidentPayload):
    incident_id = str(uuid.uuid4())
    now = _now_iso()
    logger.info(f"Triggering incident {incident_id} - Alert: {payload.alert_title}")
    
    config = {"configurable": {"thread_id": incident_id}}
    initial_state = {
        "id": incident_id,
        "alert_title": payload.alert_title,
        "alert_description": payload.alert_description,
        "service": payload.service,
        "severity": payload.severity,
        "similar_incidents": [],
        "rca": "",
        "suggested_action": "",
        "status": "triggered",
        "approved": None,
        "remediation_log": None,
        "current_node": "monitor_node",
        "created_at": now,
        "updated_at": now,
        "timeline": []
    }
    
    # Store initial state
    active_incidents[incident_id] = initial_state
    
    try:
        # Stream graph nodes up to the breakpoint (action_node)
        for event in incident_graph.stream(initial_state, config=config, stream_mode="values"):
            # Update cache with latest state
            active_incidents[incident_id] = event
            logger.info(f"Incident {incident_id} state: {event.get('status')} at {event.get('current_node')}")
            
    except Exception as e:
        logger.error(f"Error running incident graph: {e}")
        raise HTTPException(status_code=500, detail=f"Agent Graph Execution Error: {str(e)}")
        
    return active_incidents[incident_id]

@app.post("/api/v1/incidents/{incident_id}/approve")
def approve_incident(incident_id: str, payload: ApprovalPayload):
    if incident_id not in active_incidents:
        raise HTTPException(status_code=404, detail="Incident not found")
        
    incident = active_incidents[incident_id]
    if incident["status"] != "pending_approval":
        raise HTTPException(
            status_code=400, 
            detail=f"Incident cannot be approved in state: {incident['status']}. Must be pending_approval."
        )
        
    config = {"configurable": {"thread_id": incident_id}}
    
    try:
        logger.info(f"Approving incident {incident_id} - Decision: {payload.approved}")
        now = _now_iso()
        
        # 1. Update state in the checkpointer
        status = "approved" if payload.approved else "rejected"
        
        # Build timeline entry for approval
        existing_timeline = incident.get("timeline", [])
        decision_entry = {
            "node": "approval_node",
            "message": f"Operator {'approved' if payload.approved else 'rejected'} remediation action.",
            "timestamp": now
        }
        new_timeline = existing_timeline + [decision_entry]
        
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
        
        # Update local cache
        active_incidents[incident_id]["approved"] = payload.approved
        active_incidents[incident_id]["status"] = status
        active_incidents[incident_id]["current_node"] = "approval_node"
        active_incidents[incident_id]["updated_at"] = now
        active_incidents[incident_id]["timeline"] = new_timeline

        # 2. Resume execution by passing None
        for event in incident_graph.stream(None, config=config, stream_mode="values"):
            active_incidents[incident_id] = event
            logger.info(f"Incident {incident_id} post-approval: {event.get('status')} at {event.get('current_node')}")

    except Exception as e:
        logger.error(f"Error resuming incident graph: {e}")
        raise HTTPException(status_code=500, detail=f"Agent Graph Resume Error: {str(e)}")
        
    return active_incidents[incident_id]
