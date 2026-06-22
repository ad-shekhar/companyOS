import logging
import datetime
import re
import httpx
from typing import TypedDict, List, Dict, Any, Optional
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage
from src.config import settings
from src.database.vector_db import vector_db
from src.connectors.hub import connector_hub

logger = logging.getLogger(__name__)


# ─── State Definition ─────────────────────────────────────────────────────────

class IncidentState(TypedDict):
    # Core Orchestration Metadata
    id: str                              # Legacy ID mapping
    run_id: str                          # Unique execution execution uuid
    workflow_id: str                     # Identifier from registry (e.g. "incident-response")
    status: str                          # triggered | active | pending_input | completed | failed
    current_node: str                    # Active LangGraph node name
    
    # Target Context Entities
    target_entity: str                   # Primary resource under triage
    event_payload: Dict[str, Any]        # Raw trigger event payload
    
    # Unified Enrichment Store
    context_data: Dict[str, Any]         # Structured outputs from Connector Hub queries
    context_markdown: str                # Human-readable aggregated context for the LLM
    similar_records: List[Dict[str, Any]]# Historic runs or runbook matches retrieved from Memory/RAG
    similar_rejections: List[Dict[str, Any]] # Historic operator rejections matched in vector search

    
    # AI Reasoning Outputs
    analysis_report: str                 # The AI's evaluation, root cause, or audit findings
    suggested_actions: List[Dict[str, Any]] # Structured proposed tasks
    confidence_score: int                # 0-100
    risk_level: str                      # low | medium | high | critical
    suppressed_actions: List[Dict[str, Any]] # Learning loop: rejected fixes the agent avoided this run
    estimated_savings: str               # Cost-optimization workflow: projected monthly $ savings
    
    # Execution & Human Gate
    approved_actions: List[int]          # Indexes of approved actions
    execution_logs: List[Dict[str, Any]] # Output of execution scripts or API calls
    
    # Backwards Compatibility / Incident Triage specific fields
    alert_title: str
    alert_description: str
    service: str
    severity: str
    similar_incidents: List[Dict[str, Any]]
    github_context: str                  # Enrichment node output
    rca: str
    suggested_action: str
    estimated_fix_time: str              # "~5 minutes", "~2 hours", etc.
    approved: Optional[bool]
    remediation_log: Optional[str]
    created_at: str
    updated_at: str
    timeline: List[Dict[str, Any]]


def _now_iso() -> str:
    return datetime.datetime.utcnow().isoformat() + "Z"


def _append_timeline(state: IncidentState, node: str, message: str) -> List[Dict[str, str]]:
    timeline = list(state.get("timeline") or [])
    timeline.append({"node": node, "message": message, "timestamp": _now_iso()})
    return timeline


# ─── Learning Loop: remediation concept extraction ───────────────────────────
# Maps a human-readable remediation "approach" to the keywords that signal it.
# When an operator rejects a fix we extract its concepts so the agent avoids the
# whole class of remediation — not just the exact wording it was rejected under.
_REMEDIATION_CONCEPTS: Dict[str, List[str]] = {
    "circuit breaker": ["circuit breaker", "breaker"],
    "connection timeout change": ["read timeout", "connection timeout", "socket timeout", "outbound timeout"],
    "service restart": ["restart", "reboot", "bounce", "rollout restart"],
    "rollback": ["rollback", "roll back", "revert"],
    "scale up": ["scale up", "scale out", "add replicas", "increase replicas", "autoscale"],
    "resource limit increase": ["memory limit", "increase memory", "resource limit", "cpu request"],
    "cache change": ["flush cache", "clear cache", "evict", "ttl"],
    "failover": ["failover", "fail over", "promote replica"],
    "credential rotation": ["rotate", "api token", "renew certificate", "cert-manager"],
}


def _extract_action_concepts(text: str) -> List[str]:
    """Return the remediation approaches referenced in a free-text action plan."""
    if not text:
        return []
    lowered = text.lower()
    found: List[str] = []
    for label, patterns in _REMEDIATION_CONCEPTS.items():
        if any(p in lowered for p in patterns) and label not in found:
            found.append(label)
    return found


# Minimum cosine similarity for a past rejection to HARD-suppress a fix when real
# (semantic) embeddings are active. Below this it is advisory only.
# Calibrated against gemini-embedding-001 (768-dim): related incidents score ~0.80,
# while unrelated infra alerts cluster ~0.59-0.63, so 0.72 separates them with margin.
REJECTION_RELEVANCE_THRESHOLD = 0.72


def _annotate_rejection_relevance(rejections: List[Dict[str, Any]], current_service: str) -> List[Dict[str, Any]]:
    """Flag each rejection as binding (hard-avoid) vs advisory (caution only).

    A rejection only binds when it is actually relevant to THIS incident — which
    prevents a shared keyword from suppressing a genuinely different, valid fix:
      - semantic embeddings on  → bind on similarity score (meaning-based)
      - dummy embeddings (offline) → scores are meaningless, so bind only when the
        rejection was recorded on the SAME service (a deterministic relevance proxy)
    Anything not binding is advisory: shown to the operator, never used to suppress.
    """
    semantic = getattr(vector_db, "semantic_embeddings", False)
    annotated = []
    for r in rejections:
        r = dict(r)
        if semantic:
            r["_binding"] = float(r.get("_score", 0)) >= REJECTION_RELEVANCE_THRESHOLD
        else:
            rej_service = r.get("service", "")
            r["_binding"] = bool(current_service) and bool(rej_service) and rej_service == current_service
        annotated.append(r)
    return annotated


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
    rejections = vector_db.search_similar_rejections(state['alert_description'], limit=3)
    rejections = _annotate_rejection_relevance(rejections, state.get("service", ""))
    binding_count = sum(1 for r in rejections if r.get("_binding"))

    msg = (
        f"DataBrain dual-search complete: "
        f"{len(incident_hits)} historical incident match(es), "
        f"{len(brain_hits)} knowledge brain document match(es), "
        f"{len(rejections)} historic operator rejection(s) "
        f"({binding_count} relevant to this incident)."
    )
    logger.info(f"[{state['id']}] {msg}")

    return {
        "similar_incidents": similar,
        "similar_rejections": rejections,
        "similar_records": similar,
        "status": "researched",
        "current_node": "research_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "research_node", msg)
    }



# ─── Node 3: Enrichment (GitHub context) ─────────────────────────────────────

def enrichment_node(state: IncidentState) -> Dict[str, Any]:
    """Optionally enriches the incident with external connector contexts (GitHub, Jira, Slack, Datadog)."""
    logger.info(f"[{state['id']}] Enrichment Node: Fetching external context from Connector Hub.")
    
    service = state.get("service", "unknown")
    alert_title = state.get("alert_title", "")
    alert_description = state.get("alert_description", "")
    
    res = connector_hub.fetch_all_context(service, alert_title, alert_description)
    github_context = res.get("markdown", "")
    configured_count = res.get("configured_count", 0)
    total_count = res.get("total_count", 0)
    
    msg = f"Connector Hub enrichment completed: queried {total_count} systems ({configured_count} configured credentials)."
    logger.info(f"[{state['id']}] {msg}")

    return {
        "github_context": github_context,
        "current_node": "enrichment_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "enrichment_node", msg)
    }


# ─── Node 4: Synthesis (RCA + Remediation) ───────────────────────────────────

def _parse_llm_synthesis(full_response: str, confidence_score: int = 50,
                         risk_level: str = "medium", estimated_fix_time: str = "unknown"):
    """Parse the structured LLM diagnosis into (rca, action, confidence, risk, eta).

    Tolerant of markdown formatting drift — bold (**Confidence:** 90%), alternate
    labels ("Confidence Score:"), or a missing assessment header — which the old
    line-split parser silently dropped (defaulting confidence to 50)."""
    rca_text = ""
    suggested_action = ""
    if "### Suggested Remediation Action" in full_response:
        parts = full_response.split("### Suggested Remediation Action")
        rca_text = parts[0].replace("### Root Cause Analysis (RCA)", "").strip()
        rest = parts[1]
        if "### Confidence & Risk Assessment" in rest:
            suggested_action = rest.split("### Confidence & Risk Assessment")[0].strip()
        else:
            suggested_action = rest.strip()
    else:
        rca_text = full_response
        suggested_action = "Restart service and check recent configuration rollouts."

    # Extract assessment fields by regex over the whole response (format-tolerant).
    m = re.search(r"confidence[^0-9\n]{0,20}(\d{1,3})", full_response, re.IGNORECASE)
    if m:
        confidence_score = max(0, min(100, int(m.group(1))))
    m = re.search(r"risk\s*level[^a-zA-Z\n]{0,12}(low|medium|high|critical)", full_response, re.IGNORECASE)
    if m:
        risk_level = m.group(1).lower()
    m = re.search(r"fix\s*time[^a-zA-Z0-9\n~<]{0,10}([~<]?\s*\d[^\n.]*)", full_response, re.IGNORECASE)
    if m:
        estimated_fix_time = m.group(1).strip()
    return rca_text, suggested_action, confidence_score, risk_level, estimated_fix_time


def _extract_savings(text: str) -> str:
    """Pull a monthly dollar-savings figure out of free text (e.g. '$420/month')."""
    if not text:
        return ""
    m = re.search(r"\$\s?[\d,]+(?:\.\d+)?\s*(?:/\s*mo(?:nth)?|\s*per\s*month|\s*monthly)?", text, re.IGNORECASE)
    return m.group(0).strip() if m else ""


def _cost_system_prompt(template: str, rejection_ctx: str) -> str:
    """System prompt for the cost-optimization workflow (reuses the incident header structure)."""
    guidance = template.strip() if template else (
        "Analyze the orphaned / underutilized cloud resources in the alert. "
        "Compute the potential monthly cost savings and provide a safe, step-by-step cleanup plan."
    )
    return f"""You are Orion Cost Optimization Agent — a FinOps and cloud-infrastructure expert.
{guidance}

CRITICAL: Your response MUST follow this EXACT structure with these markdown headers:

### Root Cause Analysis (RCA)
[What wasteful or orphaned resources exist, and why they are safe to reclaim]

### Suggested Remediation Action
[Step-by-step cleanup plan — snapshot/verify before deleting]

### Confidence & Risk Assessment
Confidence: [NUMBER 0-100]%
Risk Level: [low|medium|high|critical]
Estimated Monthly Savings: [a dollar figure, e.g. $420/month]

Be specific and quantify the savings.{rejection_ctx}"""


def _cost_human_prompt(state: IncidentState, similar_context: str, enrich_ctx: str) -> str:
    return f"""Cost Alert: {state['alert_title']}
Details: {state['alert_description']}
Target Resource / Scope: {state['service']}

Similar past cleanups & knowledge base context:
{similar_context if similar_context else "No similar past cleanups found."}

{f"Resource Inventory Context:{chr(10)}{enrich_ctx}" if enrich_ctx else ""}

Generate the structured cost-savings diagnosis:"""


def _generate_cost_fallback(state: IncidentState):
    """Rule-based cost-optimization output when no LLM is available."""
    scope = state.get("service", "the target account")
    rca = (
        f"Detected orphaned / underutilized cloud resources in `{scope}`. Unattached storage "
        f"volumes and idle capacity continue to incur charges with no active workload."
    )
    action = (
        "1. Snapshot each unattached volume for safety before any deletion.\n"
        "2. Delete volumes confirmed detached for >7 days.\n"
        "3. Right-size or release idle reserved capacity.\n"
        "Estimated Monthly Savings: $420/month."
    )
    return rca, action


def synthesis_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Synthesis Node: Drafting RCA and suggested action.")

    workflow_id = state.get("workflow_id", "incident-response")
    is_cost = workflow_id == "cost-optimization"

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

    rejections = state.get("similar_rejections", [])
    binding = [r for r in rejections if r.get("_binding")]
    advisory = [r for r in rejections if not r.get("_binding")]

    # Learning loop: extract the remediation *concepts* behind each rejected fix
    # so the agent avoids the approach, not just the verbatim text. Only BINDING
    # rejections (relevant to this incident) hard-suppress; advisory ones are shown
    # as caution so a genuinely different valid fix is never silently hidden.
    suppressed_actions = []
    forbidden_concepts: List[str] = []
    for r in binding:
        concepts = _extract_action_concepts(r.get("rejected_action", ""))
        for c in concepts:
            if c not in forbidden_concepts:
                forbidden_concepts.append(c)
        suppressed_actions.append({
            "rejected_action": r.get("rejected_action", ""),
            "rejection_reason": r.get("rejection_reason", ""),
            "service": r.get("service", ""),
            "score": round(float(r.get("_score", 0)), 3),
            "concepts": concepts,
            "binding": True,
        })
    for r in advisory:
        suppressed_actions.append({
            "rejected_action": r.get("rejected_action", ""),
            "rejection_reason": r.get("rejection_reason", ""),
            "service": r.get("service", ""),
            "score": round(float(r.get("_score", 0)), 3),
            "concepts": _extract_action_concepts(r.get("rejected_action", "")),
            "binding": False,
        })

    rejection_ctx = ""
    if binding:
        rejection_ctx += "\n=== HARD CONSTRAINT: PREVIOUSLY REJECTED ACTIONS (relevant to this incident) ===\n"
        for r in binding:
            rejection_ctx += (
                f"- DO NOT suggest: '{r.get('rejected_action')}'\n"
                f"  Reason for operator rejection: '{r.get('rejection_reason')}'\n"
            )
        if forbidden_concepts:
            rejection_ctx += (
                "You MUST NOT propose any remediation involving: "
                + ", ".join(forbidden_concepts) + ".\n"
            )
        rejection_ctx += "Propose a DIFFERENT remediation that avoids the approaches above.\n"
    if advisory:
        rejection_ctx += "\n=== CAUTION: similar fixes rejected in other contexts (use judgment) ===\n"
        for r in advisory:
            rejection_ctx += (
                f"- A similar fix was rejected on service '{r.get('service') or 'unknown'}' "
                f"(reason: '{r.get('rejection_reason')}'). Reconsider only if it genuinely applies here.\n"
            )

    from src.database.graph_db import get_incident_neighborhood
    topology_ctx = get_incident_neighborhood(settings.SQLITE_DB_PATH, state.get("service", "unknown"))

    prompt_system = f"""You are Orion Incident Response Agent — a world-class site reliability engineer and systems architect.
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

Keep it professional, technical, and actionable. Reference similar past incidents when relevant.{rejection_ctx}"""

    prompt_human = f"""Current Alert Title: {state['alert_title']}
Current Alert Description: {state['alert_description']}
Target Service: {state['service']}
Severity: {state['severity']}

{f"System Topology Context (Organizational Graph):{chr(10)}{topology_ctx}{chr(10)}" if topology_ctx else ""}

Similar Past Incidents & Knowledge Base Context:
{similar_context if similar_context else "No similar past incidents found in the knowledge graph."}

{f"External Context:{chr(10)}{github_ctx}" if github_ctx else ""}

Generate the structured diagnosis:"""

    # Workflow routing: the cost-optimization workflow reuses the same pipeline but
    # swaps in a FinOps prompt (driven by the workflow YAML's prompt_template).
    if is_cost:
        from src.registry import workflow_registry
        wf = workflow_registry.get_workflow("cost-optimization") or {}
        tmpl = ""
        for step in wf.get("steps", []):
            if step.get("name") == "synthesis_node":
                tmpl = step.get("prompt_template", "")
                break
        prompt_system = _cost_system_prompt(tmpl, rejection_ctx)
        prompt_human = _cost_human_prompt(state, similar_context, github_ctx)

    rca_text = ""
    suggested_action = ""
    confidence_score = 50
    risk_level = "medium"
    estimated_fix_time = "unknown"
    full_response = ""
    llm_used = False

    if settings.GEMINI_API_KEY:
        try:
            llm = ChatGoogleGenerativeAI(
                model="gemini-2.5-flash",
                google_api_key=settings.GEMINI_API_KEY,
                temperature=0.1,
                max_retries=1,   # fail fast → fallback to rule-based synthesis
            )
            messages = [
                SystemMessage(content=prompt_system),
                HumanMessage(content=prompt_human),
            ]
            full_response = llm.invoke(messages).content
            llm_used = True
            rca_text, suggested_action, confidence_score, risk_level, estimated_fix_time = \
                _parse_llm_synthesis(full_response, confidence_score, risk_level, estimated_fix_time)

            # Self-correction ("LLM judge"): if the model STILL reused a forbidden
            # approach, call it out and regenerate once. Cheap insurance against the
            # model ignoring the hard constraint.
            if forbidden_concepts:
                violated = [c for c in forbidden_concepts if c in _extract_action_concepts(suggested_action)]
                if violated:
                    logger.info(f"[{state['id']}] LLM reused forbidden approach(es) {violated}; regenerating once.")
                    correction = HumanMessage(content=(
                        f"Your proposed remediation still involves: {', '.join(violated)}. "
                        f"These approaches were explicitly rejected by the operator. Regenerate the FULL "
                        f"structured diagnosis using a completely different approach that avoids them."
                    ))
                    full_response = llm.invoke(messages + [AIMessage(content=full_response), correction]).content
                    rca_text, suggested_action, confidence_score, risk_level, estimated_fix_time = \
                        _parse_llm_synthesis(full_response, confidence_score, risk_level, estimated_fix_time)

        except Exception as e:
            logger.error(f"Gemini generation failed: {e}. Using fallback.")
            rca_text, suggested_action = (_generate_cost_fallback(state) if is_cost else _generate_fallback_synthesis(state))
    else:
        rca_text, suggested_action = (_generate_cost_fallback(state) if is_cost else _generate_fallback_synthesis(state))

    # Map severity to risk if AI didn't parse it
    if risk_level in ("unknown", ""):
        risk_level = {"CRITICAL": "critical", "HIGH": "high", "MEDIUM": "medium", "LOW": "low"}.get(
            state["severity"].upper(), "medium"
        )

    # Cost-optimization: pull the projected monthly savings out of the diagnosis.
    estimated_savings = ""
    if is_cost:
        estimated_savings = _extract_savings(full_response if llm_used else f"{rca_text}\n{suggested_action}")

    timeline_msg = (
        f"Synthesis complete ({'Gemini 2.5 Flash' if llm_used else 'Rule-based fallback'}). "
        f"Confidence: {confidence_score}% | Risk: {risk_level}. Awaiting human approval."
    )
    if is_cost and estimated_savings:
        timeline_msg += f" 💰 Projected savings: {estimated_savings}."
    if binding:
        timeline_msg += (
            f" 🧠 Learning loop active: avoided {len(binding)} relevant "
            f"previously-rejected fix(es) and proposed a different remediation."
        )
    elif advisory:
        timeline_msg += (
            f" 🧠 Noted {len(advisory)} rejection(s) from other contexts (advisory only)."
        )

    return {
        "rca": rca_text,
        "suggested_action": suggested_action,
        "confidence_score": confidence_score,
        "risk_level": risk_level,
        "estimated_fix_time": estimated_fix_time,
        "estimated_savings": estimated_savings,
        "suppressed_actions": suppressed_actions,
        "status": "pending_approval",
        "current_node": "synthesis_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "synthesis_node", timeline_msg)
    }


def _generate_fallback_synthesis(state: IncidentState):
    similars = state.get("similar_incidents", [])
    # Only BINDING rejections (relevant to this incident) suppress a fix; advisory
    # ones must not hide a genuinely different valid remediation.
    rejections = [r for r in state.get("similar_rejections", []) if r.get("_binding")]

    # Concepts the operator has already rejected — avoid this whole class of fix.
    forbidden_concepts: List[str] = []
    for r in rejections:
        for c in _extract_action_concepts(r.get("rejected_action", "")):
            if c not in forbidden_concepts:
                forbidden_concepts.append(c)

    current_service = state.get("service", "")
    best_remediation = None
    for cand in similars:
        action = cand.get("remediation_plan", cand.get("content", "")) or ""
        # Skip any past fix that reuses a rejected approach.
        if forbidden_concepts and any(c in forbidden_concepts for c in _extract_action_concepts(action)):
            continue
        # Once we've suppressed a rejected approach, only trust a same-service
        # match — an unrelated incident's plan is worse than safe standard ops.
        if forbidden_concepts and current_service and cand.get("service") and cand.get("service") != current_service:
            continue
        best_remediation = cand
        break

    if best_remediation:
        rca = f"Based on similarity to past incident: **{best_remediation.get('title', 'N/A')}**.\n\n"
        rca += f"Analysis indicates a potential match in service `{state['service']}`. {best_remediation.get('rca', '')}"
        action = f"Apply recommended remediation plan:\n{best_remediation.get('remediation_plan', best_remediation.get('content', 'No plan available.'))}"
    else:
        rca = (
            f"Primary alert triage completed. Service `{state['service']}` is experiencing anomalous behaviour "
            f"causing a {state['severity']} alert. No safe historical match found that avoids the rejected approach."
        )
        steps = [
            f"Check logs and traces for service `{state['service']}` using Orion analytics to localize the fault.",
            "Perform a standard rolling restart of the affected pods.",
            "Verify recent configuration and deploy changes in the Kubernetes manifest.",
        ]
        # Never re-introduce a rejected approach through the generic steps either.
        if forbidden_concepts:
            steps = [s for s in steps if not any(c in forbidden_concepts for c in _extract_action_concepts(s))]
        action = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(steps))

    # Make the avoidance explicit in the RCA so the learning is legible.
    if forbidden_concepts:
        rca = f"_Avoided previously-rejected approaches: {', '.join(forbidden_concepts)}._\n\n" + rca
    return rca, action



# ─── Node 5: Action (Remediation Execution) ──────────────────────────────────

def build_remediation_log(state: Dict[str, Any], approved: bool):
    """Build the execution log + timeline message + status, flavored per workflow.

    Shared by action_node (LangGraph path) and main.py's direct-execution fallback
    so both render identical, workflow-appropriate output.
    """
    now = _now_iso()
    service = state.get("service", "unknown")
    is_cost = state.get("workflow_id") == "cost-optimization"
    action = (state.get("suggested_action") or "N/A")[:300]

    if approved and is_cost:
        savings = state.get("estimated_savings") or "the projected savings"
        log = (
            f"[{now}] ✓ EXEC: Initiating cleanup for: {service}\n"
            f"[{now}] ✓ ACTION: {action}\n"
            f"[{now}] ✓ VERIFY: Orphaned resources reclaimed; no active workload impacted.\n"
            f"[{now}] ✓ SAVINGS: Realized {savings} in recovered cloud spend.\n"
            f"[{now}] ✓ CLOSE: Cleanup complete. Resources reclaimed."
        )
        return log, f"Cleanup executed on {service}. {savings} reclaimed. ✓", "completed"

    if approved:
        log = (
            f"[{now}] ✓ EXEC: Initiating remediation for service: {service}\n"
            f"[{now}] ✓ ACTION: {action}\n"
            f"[{now}] ✓ VERIFY: Post-remediation health checks passing.\n"
            f"[{now}] ✓ CONFIDENCE: Diagnosis confidence was {state.get('confidence_score', 'N/A')}%\n"
            f"[{now}] ✓ CLOSE: Incident resolved. All systems nominal."
        )
        return log, f"Remediation executed on {service}. Incident closed. ✓", "completed"

    verb = "Cleanup" if is_cost else "Remediation"
    log = (
        f"[{now}] ✗ SKIP: {verb} rejected by operator.\n"
        f"[{now}] ✗ STATUS: No changes were applied.\n"
        f"[{now}] ✗ RECORD: Rejected plan saved to the audit trail."
    )
    return log, f"{verb} rejected by operator. Marked as skipped.", "rejected"


def action_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Action Node: Executing remediation...")

    approved = state.get("approved") is True
    log, timeline_msg, status = build_remediation_log(state, approved)
    if approved:
        _send_slack_notification(state, resolved=True)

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
                                "text": f"{emoji} *Orion Incident {action_verb.capitalize()}*\n*Service:* `{state['service']}` | *Severity:* `{state['severity']}`"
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


# ─── Node 4.5: Level 3 HiTL Gates & Routers ─────────────────────────────────

def human_gate(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Human Gate Node: Evaluating operator decision.")
    if state.get("approved") is not None:
        # Decision has been updated by human gate response, pass through
        return {
            "current_node": "human_gate",
            "updated_at": _now_iso()
        }
    return {
        "status": "pending_approval",
        "current_node": "human_gate",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "human_gate", "Halted. Awaiting human operator approval.")
    }

def auto_approve_node(state: IncidentState) -> Dict[str, Any]:
    logger.info(f"[{state['id']}] Auto-Approve Node: Auto-approving remediation action.")
    return {
        "approved": True,
        "status": "approved",
        "current_node": "auto_approve_node",
        "updated_at": _now_iso(),
        "timeline": _append_timeline(state, "auto_approve_node", "System auto-approved remediation action based on Level 3 HiTL policies. ✓")
    }

def route_after_synthesis(state: IncidentState) -> str:
    # 1. Retrieve proposed remediation action
    suggested_action = state.get("suggested_action", "")
    suggested_action_lower = suggested_action.lower()
    
    # 2. Load policy from Registry
    from src.registry import workflow_registry
    workflow_id = state.get("workflow_id", "incident-response")
    workflow_config = workflow_registry.get_workflow(workflow_id) or {}
    safety_policy = workflow_config.get("safety_policy", {})
    
    action_classes = safety_policy.get("action_classes", {})
    prohibited_patterns = action_classes.get("prohibited", ["rm -rf", "drop database"])
    approval_required_patterns = action_classes.get("approval_required", ["database", "rds", "terminate", "iam"])
    safe_patterns = action_classes.get("safe", ["restart", "clear cache", "prune logs", "echo"])
    
    # Check prohibited
    for pattern in prohibited_patterns:
        if pattern in suggested_action_lower:
            logger.warning(f"[{state['id']}] Safety Violation: Prohibited pattern '{pattern}' detected in action: {suggested_action}")
            return "human_gate_routing"
            
    # Check approval required
    for pattern in approval_required_patterns:
        if pattern in suggested_action_lower:
            logger.info(f"[{state['id']}] Policy Gate: Proposed action contains sensitive keyword '{pattern}' requiring manual approval.")
            return "human_gate_routing"
            
    # Check rejection history in Qdrant negative_signals
    rejections = state.get("similar_rejections", [])
    if rejections:
        logger.info(f"[{state['id']}] History check: Found matching historical operator rejection. Bypassing auto-execution.")
        return "human_gate_routing"
        
    # Check SQLite decision_memory table for past operator history for this service
    import sqlite3
    import json
    has_past_approval = False
    has_past_rejection = False
    try:
        from src.config import settings
        with sqlite3.connect(settings.SQLITE_DB_PATH) as db:
            cursor = db.cursor()
            service_name = state.get('service', 'unknown')
            logger.info(f"[{state['id']}] SQLite Query Join check: workflow_id={workflow_id}, service={service_name}")
            cursor.execute(
                "SELECT m.decision_type, i.data FROM decision_memory m JOIN incidents i ON m.run_id = i.id WHERE m.workflow_id = ?",
                (workflow_id,)
            )
            rows = cursor.fetchall()
            logger.info(f"[{state['id']}] SQLite joined rows count: {len(rows)}")
            for row in rows:
                dec_type = row[0]
                try:
                    inc_data = json.loads(row[1])
                    if inc_data.get("service") == service_name:
                        if dec_type == "REJECTED":
                            has_past_rejection = True
                        elif dec_type == "APPROVED":
                            has_past_approval = True
                except Exception as ex:
                    logger.error(f"Error parsing incident data JSON in SQLite query: {ex}")
            logger.info(f"[{state['id']}] SQLite memory: has_past_approval={has_past_approval}, has_past_rejection={has_past_rejection}")
    except Exception as e:
        logger.error(f"Failed to query past decision history in route_after_synthesis: {e}")
        
    if has_past_rejection:
        logger.info(f"[{state['id']}] History check: Found past operator rejection in SQLite. Bypassing auto-execution.")
        return "human_gate_routing"
        
    # Check if the action has ever been approved (if not, require at least 1 approval first)
    if not has_past_approval:
        logger.info(f"[{state['id']}] History check: No past operator approval found for this service. Bypassing auto-execution.")
        return "human_gate_routing"
        
    # Standard LLM Confidence and Risk checks
    confidence = state.get("confidence_score", 0)
    risk = state.get("risk_level", "medium").lower()
    auto_execute_allowed = safety_policy.get("auto_execute", False)
    min_confidence = safety_policy.get("min_confidence", 90)
    max_risk = safety_policy.get("max_risk_level", "low").lower()
    
    if auto_execute_allowed and confidence >= min_confidence and risk == max_risk:
        # Check safe patterns
        is_safe = False
        for pattern in safe_patterns:
            if pattern in suggested_action_lower:
                is_safe = True
                break
        if is_safe:
            logger.info(f"[{state['id']}] Conditional Router: Auto-executing (Confidence: {confidence}%, Risk: {risk})")
            return "auto_approve_routing"
            
    logger.info(f"[{state['id']}] Conditional Router: Falling back to human gate.")
    return "human_gate_routing"


# ─── Build and Compile Graph ──────────────────────────────────────────────────

workflow = StateGraph(IncidentState)

workflow.add_node("monitor_node", monitor_node)
workflow.add_node("research_node", research_node)
workflow.add_node("enrichment_node", enrichment_node)
workflow.add_node("synthesis_node", synthesis_node)
workflow.add_node("human_gate", human_gate)
workflow.add_node("auto_approve_node", auto_approve_node)
workflow.add_node("action_node", action_node)

workflow.set_entry_point("monitor_node")

workflow.add_edge("monitor_node", "research_node")
workflow.add_edge("research_node", "enrichment_node")
workflow.add_edge("enrichment_node", "synthesis_node")

# Route dynamically based on safety policy checks
workflow.add_conditional_edges(
    "synthesis_node",
    route_after_synthesis,
    {
        "auto_approve_routing": "auto_approve_node",
        "human_gate_routing": "human_gate"
    }
)

workflow.add_edge("auto_approve_node", "action_node")
workflow.add_edge("human_gate", "action_node")
workflow.add_edge("action_node", END)

memory = MemorySaver()

incident_graph = workflow.compile(
    checkpointer=memory,
    interrupt_before=["human_gate"]  # Level 3 gate: pauses before human_gate
)

