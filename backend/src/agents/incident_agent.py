import logging
import datetime
from typing import TypedDict, List, Dict, Any, Optional
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import SystemMessage, HumanMessage
from src.config import settings
from src.database.vector_db import vector_db

logger = logging.getLogger(__name__)

# State definition
class IncidentState(TypedDict):
    id: str
    alert_title: str
    alert_description: str
    service: str
    severity: str
    similar_incidents: List[Dict[str, Any]]
    rca: str
    suggested_action: str
    status: str  # "triggered", "researched", "synthesized", "pending_approval", "approved", "rejected", "completed"
    approved: Optional[bool]
    remediation_log: Optional[str]
    current_node: str
    created_at: str
    updated_at: str
    timeline: List[Dict[str, str]]  # Audit trail of node transitions

def _now_iso() -> str:
    return datetime.datetime.utcnow().isoformat() + "Z"

def _append_timeline(state: IncidentState, node: str, message: str) -> List[Dict[str, str]]:
    timeline = list(state.get("timeline") or [])
    timeline.append({
        "node": node,
        "message": message,
        "timestamp": _now_iso()
    })
    return timeline

# Node 1: Monitor / Parse Alert
def monitor_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Monitor Node: Parsing alert '{state['alert_title']}'")
    return {
        "status": "triggered",
        "current_node": "monitor_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "monitor_node", f"Alert ingested: {state['alert_title'][:80]}")
    }

# Node 2: Research past incidents (RAG)
def research_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Research Node: Querying past incidents for '{state['alert_description']}'")
    similar = vector_db.search_similar_incidents(state['alert_description'], limit=2)
    logger.info(f"[{state['id']}] Research Node: Found {len(similar)} similar incidents.")
    msg = f"DataBrain RAG retrieved {len(similar)} historical match(es) for this alert pattern."
    return {
        "similar_incidents": similar,
        "status": "researched",
        "current_node": "research_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "research_node", msg)
    }

# Node 3: Synthesis (RCA & Remediation Draft)
def synthesis_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Synthesis Node: Drafting RCA and suggested action.")
    
    similar_context = ""
    for idx, incident in enumerate(state.get("similar_incidents", [])):
        similar_context += f"\n--- Past Incident #{idx+1} ---\n"
        similar_context += f"Title: {incident.get('title')}\n"
        similar_context += f"RCA: {incident.get('rca')}\n"
        similar_context += f"Remediation: {incident.get('remediation_plan')}\n"

    prompt_system = """You are CompanyOS Incident Response Agent, a world-class site reliability engineer.
Your task is to analyze an incoming infrastructure/service alert, review similar past incidents, and output a detailed Root Cause Analysis (RCA) and a Suggested Action.

CRITICAL: Your output MUST contain two distinct markdown sections:
1. "### Root Cause Analysis (RCA)"
2. "### Suggested Remediation Action"

Keep the response professional, technical, and actionable. Be concise. If the similar incidents seem highly relevant, adapt their root causes and resolutions to the current service alert."""

    prompt_human = f"""Current Alert Title: {state['alert_title']}
Current Alert Description: {state['alert_description']}
Target Service: {state['service']}
Severity: {state['severity']}

Similar Past Incidents Context:
{similar_context if similar_context else "No similar past incidents found in the knowledge graph."}

Generate the RCA and Suggested Remediation Action:"""

    rca_text = ""
    suggested_action = ""
    llm_used = False

    # Call Gemini LLM if API key is provided
    if settings.GEMINI_API_KEY:
        try:
            llm = ChatGoogleGenerativeAI(
                model="gemini-2.0-flash",
                google_api_key=settings.GEMINI_API_KEY,
                temperature=0.1
            )
            response = llm.invoke([
                SystemMessage(content=prompt_system),
                HumanMessage(content=prompt_human)
            ])
            full_response = response.content
            llm_used = True
            
            # Parse sections
            if "### Suggested Remediation Action" in full_response:
                parts = full_response.split("### Suggested Remediation Action")
                rca_text = parts[0].replace("### Root Cause Analysis (RCA)", "").strip()
                suggested_action = parts[1].strip()
            else:
                rca_text = full_response
                suggested_action = "Restart service and check recent configuration rollouts."
                
        except Exception as e:
            err_str = str(e)
            if "API_KEY" in err_str or "invalid" in err_str.lower() or "credentials" in err_str.lower():
                logger.error(f"Gemini API key is invalid or missing: {e}")
            elif "quota" in err_str.lower() or "429" in err_str:
                logger.error(f"Gemini quota exceeded: {e}")
            else:
                logger.error(f"Gemini generation failed: {e}")
            logger.info("Falling back to rule-based template synthesis.")
            rca_text, suggested_action = _generate_fallback_synthesis(state)
    else:
        logger.info("No GEMINI_API_KEY set. Using offline rule-based synthesis fallback.")
        rca_text, suggested_action = _generate_fallback_synthesis(state)

    timeline_msg = f"LLM synthesis complete ({'Gemini 2.0 Flash' if llm_used else 'Rule-based fallback'}). RCA generated. Awaiting human approval."
    return {
        "rca": rca_text,
        "suggested_action": suggested_action,
        "status": "pending_approval",
        "current_node": "synthesis_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "synthesis_node", timeline_msg)
    }

def _generate_fallback_synthesis(state: IncidentState) -> tuple[str, str]:
    similars = state.get("similar_incidents", [])
    if similars:
        best_match = similars[0]
        rca = f"Based on similarity to past incident: **{best_match.get('title')}**.\n\n"
        rca += f"Analysis indicates a potential match in service `{state['service']}`. {best_match.get('rca')}"
        action = f"Apply recommended remediation plan:\n{best_match.get('remediation_plan')}"
    else:
        rca = f"Primary alert triage completed. Service `{state['service']}` is experiencing anomalous behaviour causing a {state['severity']} alert. No historical matches found in DataBrain vector DB."
        action = f"1. Check logs for service `{state['service']}` using CompanyOS analytics.\n2. Perform standard rolling restart of pods."
    return rca, action

# Node 4: Action Node (Simulated execution)
def action_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Action Node: Executing remediation...")
    
    if state.get("approved") is True:
        log = f"[{_now_iso()}] ✓ EXEC: Initiating remediation for service: {state['service']}\n"
        log += f"[{_now_iso()}] ✓ ACTION: {state['suggested_action'][:200]}\n"
        log += f"[{_now_iso()}] ✓ VERIFY: Post-remediation health checks passing.\n"
        log += f"[{_now_iso()}] ✓ CLOSE: Incident resolved. All systems nominal."
        status = "completed"
        timeline_msg = f"Remediation executed successfully on {state['service']}. Incident closed."
    else:
        log = f"[{_now_iso()}] ✗ SKIP: Remediation rejected by operator.\n"
        log += f"[{_now_iso()}] ✗ STATUS: Incident remains unresolved. Manual intervention required."
        status = "rejected"
        timeline_msg = "Remediation rejected by operator. Incident marked as skipped."
        
    logger.info(f"[{state['id']}] Action Node Result: {status}")
    return {
        "remediation_log": log,
        "status": status,
        "current_node": "action_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "action_node", timeline_msg)
    }

# Build and compile Graph
workflow = StateGraph(IncidentState)

# Add nodes
workflow.add_node("monitor_node", monitor_node)
workflow.add_node("research_node", research_node)
workflow.add_node("synthesis_node", synthesis_node)
workflow.add_node("action_node", action_node)

# Set entry point
workflow.set_entry_point("monitor_node")

# Define edges
workflow.add_edge("monitor_node", "research_node")
workflow.add_edge("research_node", "synthesis_node")
workflow.add_edge("synthesis_node", "action_node")
workflow.add_edge("action_node", END)

# In-memory checkpointer for managing state during breakpoints
memory = MemorySaver()

# Compile the graph.
# We set a breakpoint BEFORE the action_node, requiring human interaction.
incident_graph = workflow.compile(
    checkpointer=memory,
    interrupt_before=["action_node"]
)
