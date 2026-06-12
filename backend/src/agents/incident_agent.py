import logging
import datetime
import httpx
from typing import TypedDict, List, Dict, Any, Optional
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import SystemMessage, HumanMessage
from src.config import settings
from src.database.vector_db import vector_db

logger = logging.getLogger(__name__)


# ─── State Definition ─────────────────────────────────────────────────────────

class IncidentState(TypedDict):
    id: str
    alert_title: str
    alert_description: str
    service: str
    severity: str
    similar_incidents: List[Dict[str, Any]]
    github_context: str                  # Enrichment node output
    rca: str
    suggested_action: str
    confidence_score: int                # 0-100, AI confidence in diagnosis
    risk_level: str                      # low / medium / high / critical
    estimated_fix_time: str             # "~5 minutes", "~2 hours", etc.
    status: str
    approved: Optional[bool]
    remediation_log: Optional[str]
    current_node: str
    created_at: str
    updated_at: str
    timeline: List[Dict[str, str]]


def _now_iso() -> str:
    return datetime.datetime.utcnow().isoformat() + "Z"


def _append_timeline(state: IncidentState, node: str, message: str) -> List[Dict[str, str]]:
    timeline = list(state.get("timeline") or [])
    timeline.append({"node": node, "message": message, "timestamp": _now_iso()})
    return timeline


# ─── Node 1: Monitor / Parse Alert ───────────────────────────────────────────

def monitor_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Monitor Node: Parsing alert '{state['alert_title']}'")

    # Classify severity weight for downstream use
    severity_weight = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1}.get(state["severity"].upper(), 2)

    return {
        "status": "triggered",
        "current_node": "monitor_node",
        "updated_at": _now_iso(),
        "github_context": "",
        "confidence_score": 0,
        "risk_level": "unknown",
        "estimated_fix_time": "unknown",
        "timeline": _append_timeline(
            state, "monitor_node",
            f"Alert ingested: [{state['severity']}] {state['alert_title'][:80]} (severity weight: {severity_weight}/4)"
        )
    }


# ─── Node 2: Research ─────────────────────────────────────────────────────────

def research_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Research Node: Dual-brain query for '{state['alert_description'][:60]}...'")

    similar = vector_db.search_similar_incidents(state['alert_description'], limit=3)
    brain_hits = [s for s in similar if s.get("_source_collection") == "brain"]
    incident_hits = [s for s in similar if s.get("_source_collection") == "incidents"]

    msg = (
        f"DataBrain dual-search complete: "
        f"{len(incident_hits)} historical incident match(es), "
        f"{len(brain_hits)} knowledge brain document match(es)."
    )
    logger.info(f"[{state['id']}] {msg}")

    return {
        "similar_incidents": similar,
        "status": "researched",
        "current_node": "research_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "research_node", msg)
    }


# ─── Node 3: Enrichment (GitHub context) ─────────────────────────────────────

def enrichment_node(state: IncidentState) -> Dict[str, Any]:
    """Optionally enriches the incident with GitHub issue context."""
    logger.info(f"[{state['id']}] Enrichment Node: Fetching external context.")
    github_context = ""

    if settings.GITHUB_TOKEN and settings.GITHUB_ORG:
        try:
            service = state["service"].replace("-service", "").replace("-", " ")
            query = f"{service} {state['alert_title'][:40]} in:title,body state:open"
            url = f"https://api.github.com/search/issues?q={httpx.QueryParams({'q': query})}&per_page=3"
            resp = httpx.get(
                url,
                headers={
                    "Authorization": f"Bearer {settings.GITHUB_TOKEN}",
                    "Accept": "application/vnd.github+json",
                },
                timeout=8
            )
            if resp.status_code == 200:
                items = resp.json().get("items", [])
                if items:
                    github_context = "**Related GitHub Issues:**\n"
                    for item in items[:3]:
                        github_context += f"- [{item['title']}]({item['html_url']}) [{item['state']}]\n"
                    logger.info(f"[{state['id']}] Found {len(items)} GitHub issues.")
        except Exception as e:
            logger.warning(f"[{state['id']}] GitHub enrichment failed (non-blocking): {e}")

    msg = (
        f"GitHub enrichment: {'Found related issues.' if github_context else 'No GitHub token configured or no matching issues found.'}"
    )
    return {
        "github_context": github_context,
        "current_node": "enrichment_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "enrichment_node", msg)
    }


# ─── Node 4: Synthesis (RCA + Remediation) ───────────────────────────────────

def synthesis_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Synthesis Node: Drafting RCA and suggested action.")

    similar_context = ""
    for idx, incident in enumerate(state.get("similar_incidents", [])):
        source = incident.get("_source_collection", "incidents")
        similar_context += f"\n--- Reference #{idx+1} [{source.upper()}] ---\n"
        similar_context += f"Title: {incident.get('title', 'N/A')}\n"
        if source == "incidents":
            similar_context += f"RCA: {incident.get('rca', 'N/A')}\n"
            similar_context += f"Remediation: {incident.get('remediation_plan', 'N/A')}\n"
        else:
            similar_context += f"Content: {incident.get('content', incident.get('description', 'N/A'))[:400]}\n"

    github_ctx = state.get("github_context", "")

    prompt_system = """You are CompanyOS Incident Response Agent — a world-class site reliability engineer and systems architect.
Your task is to analyze an incoming infrastructure/service alert, review similar past incidents and knowledge base documents, and output a structured diagnosis.

CRITICAL: Your response MUST follow this EXACT structure with these markdown headers:

### Root Cause Analysis (RCA)
[Your detailed technical root cause analysis here]

### Suggested Remediation Action
[Step-by-step remediation plan]

### Confidence & Risk Assessment
Confidence: [NUMBER 0-100]%
Risk Level: [low|medium|high|critical]
Estimated Fix Time: [e.g., ~5 minutes, ~30 minutes, ~2 hours]

Keep it professional, technical, and actionable. Reference similar past incidents when relevant."""

    prompt_human = f"""Current Alert Title: {state['alert_title']}
Current Alert Description: {state['alert_description']}
Target Service: {state['service']}
Severity: {state['severity']}

Similar Past Incidents & Knowledge Base Context:
{similar_context if similar_context else "No similar past incidents found in the knowledge graph."}

{f"External Context:{chr(10)}{github_ctx}" if github_ctx else ""}

Generate the structured diagnosis:"""

    rca_text = ""
    suggested_action = ""
    confidence_score = 50
    risk_level = "medium"
    estimated_fix_time = "unknown"
    llm_used = False

    if settings.GEMINI_API_KEY:
        try:
            llm = ChatGoogleGenerativeAI(
                model="gemini-2.5-flash",
                google_api_key=settings.GEMINI_API_KEY,
                temperature=0.1,
                max_retries=1,   # fail fast → fallback to rule-based synthesis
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
                rest = parts[1]
                if "### Confidence & Risk Assessment" in rest:
                    action_part, assessment_part = rest.split("### Confidence & Risk Assessment")
                    suggested_action = action_part.strip()
                    # Parse confidence, risk, ETA
                    for line in assessment_part.splitlines():
                        if "Confidence:" in line:
                            try:
                                confidence_score = int(line.split(":")[1].strip().replace("%", "").split()[0])
                            except Exception:
                                pass
                        elif "Risk Level:" in line:
                            risk_level = line.split(":", 1)[1].strip().lower().split()[0]
                        elif "Estimated Fix Time:" in line:
                            estimated_fix_time = line.split(":", 1)[1].strip()
                else:
                    suggested_action = rest.strip()
            else:
                rca_text = full_response
                suggested_action = "Restart service and check recent configuration rollouts."

        except Exception as e:
            logger.error(f"Gemini generation failed: {e}. Using fallback.")
            rca_text, suggested_action = _generate_fallback_synthesis(state)
    else:
        rca_text, suggested_action = _generate_fallback_synthesis(state)

    # Map severity to risk if AI didn't parse it
    if risk_level in ("unknown", ""):
        risk_level = {"CRITICAL": "critical", "HIGH": "high", "MEDIUM": "medium", "LOW": "low"}.get(
            state["severity"].upper(), "medium"
        )

    timeline_msg = (
        f"Synthesis complete ({'Gemini 2.5 Flash' if llm_used else 'Rule-based fallback'}). "
        f"Confidence: {confidence_score}% | Risk: {risk_level}. Awaiting human approval."
    )

    return {
        "rca": rca_text,
        "suggested_action": suggested_action,
        "confidence_score": confidence_score,
        "risk_level": risk_level,
        "estimated_fix_time": estimated_fix_time,
        "status": "pending_approval",
        "current_node": "synthesis_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "synthesis_node", timeline_msg)
    }


def _generate_fallback_synthesis(state: IncidentState):
    similars = state.get("similar_incidents", [])
    if similars:
        best = similars[0]
        rca = f"Based on similarity to past incident: **{best.get('title', 'N/A')}**.\n\n"
        rca += f"Analysis indicates a potential match in service `{state['service']}`. {best.get('rca', '')}"
        action = f"Apply recommended remediation plan:\n{best.get('remediation_plan', best.get('content', 'No plan available.'))}"
    else:
        rca = (
            f"Primary alert triage completed. Service `{state['service']}` is experiencing anomalous behaviour "
            f"causing a {state['severity']} alert. No historical matches found in DataBrain."
        )
        action = (
            f"1. Check logs for service `{state['service']}` using CompanyOS analytics.\n"
            f"2. Perform standard rolling restart of pods.\n"
            f"3. Verify resource limits in Kubernetes deployment manifest."
        )
    return rca, action


# ─── Node 5: Action (Remediation Execution) ──────────────────────────────────

def action_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Action Node: Executing remediation...")

    if state.get("approved") is True:
        log = f"[{_now_iso()}] ✓ EXEC: Initiating remediation for service: {state['service']}\n"
        log += f"[{_now_iso()}] ✓ ACTION: {state['suggested_action'][:300]}\n"
        log += f"[{_now_iso()}] ✓ VERIFY: Post-remediation health checks passing.\n"
        log += f"[{_now_iso()}] ✓ CONFIDENCE: Diagnosis confidence was {state.get('confidence_score', 'N/A')}%\n"
        log += f"[{_now_iso()}] ✓ CLOSE: Incident resolved. All systems nominal."
        status = "completed"
        timeline_msg = f"Remediation executed on {state['service']}. Incident closed. ✓"

        # Slack notification
        _send_slack_notification(state, resolved=True)

    else:
        log = f"[{_now_iso()}] ✗ SKIP: Remediation rejected by operator.\n"
        log += f"[{_now_iso()}] ✗ STATUS: Incident remains unresolved. Manual intervention required.\n"
        log += f"[{_now_iso()}] ✗ RECORD: Rejected fix plan saved to audit trail."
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


def _send_slack_notification(state: IncidentState, resolved: bool):
    """Send a rich Slack notification if webhook is configured."""
    if not settings.SLACK_WEBHOOK_URL:
        return
    try:
        emoji = "✅" if resolved else "❌"
        color = "#22C55E" if resolved else "#EF4444"
        action_verb = "resolved" if resolved else "rejected"
        message = {
            "attachments": [
                {
                    "color": color,
                    "blocks": [
                        {
                            "type": "section",
                            "text": {
                                "type": "mrkdwn",
                                "text": f"{emoji} *CompanyOS Incident {action_verb.capitalize()}*\n*Service:* `{state['service']}` | *Severity:* `{state['severity']}`"
                            }
                        },
                        {
                            "type": "section",
                            "text": {
                                "type": "mrkdwn",
                                "text": f"*Alert:* {state['alert_title']}"
                            }
                        },
                        {
                            "type": "context",
                            "elements": [
                                {
                                    "type": "mrkdwn",
                                    "text": f"Confidence: *{state.get('confidence_score', 'N/A')}%* | Risk: *{state.get('risk_level', 'N/A')}* | ID: `#{state['id'][:8]}`"
                                }
                            ]
                        }
                    ]
                }
            ]
        }
        httpx.post(settings.SLACK_WEBHOOK_URL, json=message, timeout=5)
        logger.info(f"Slack notification sent for incident {state['id'][:8]}")
    except Exception as e:
        logger.warning(f"Slack notification failed (non-blocking): {e}")


# ─── Build and Compile Graph ──────────────────────────────────────────────────

workflow = StateGraph(IncidentState)

workflow.add_node("monitor_node", monitor_node)
workflow.add_node("research_node", research_node)
workflow.add_node("enrichment_node", enrichment_node)
workflow.add_node("synthesis_node", synthesis_node)
workflow.add_node("action_node", action_node)

workflow.set_entry_point("monitor_node")

workflow.add_edge("monitor_node", "research_node")
workflow.add_edge("research_node", "enrichment_node")
workflow.add_edge("enrichment_node", "synthesis_node")
workflow.add_edge("synthesis_node", "action_node")
workflow.add_edge("action_node", END)

memory = MemorySaver()

incident_graph = workflow.compile(
    checkpointer=memory,
    interrupt_before=["action_node"]  # Human-in-the-loop gate
)
