"""End-to-end smoke test for the incident-response happy path.

Exercises the full closed loop with no external services: trigger an alert, wait
for the AI to reach the human-approval gate, approve it, and confirm the
remediation runs to completion. Relies entirely on the app's offline fallbacks
(DummyEmbedder, rule-based synthesis, mock connector data) configured in
conftest.py.
"""
import time

ALERT_PAYLOAD = {
    "alert_title": "Pod billing-service OOMKilled",
    "alert_description": (
        "Container billing-service terminated with exit code 137 (Out of Memory) "
        "during the nightly invoice calculation run."
    ),
    "service": "billing-service",
    "severity": "CRITICAL",
}


def _poll_for_status(client, incident_id, target_status, timeout_s):
    """Poll GET /incidents/{id} every 0.5s until status == target_status.

    Returns the incident dict on success; raises AssertionError with the last
    seen status + timeline on timeout.
    """
    deadline = time.monotonic() + timeout_s
    last_incident = None
    while time.monotonic() < deadline:
        resp = client.get(f"/api/v1/incidents/{incident_id}")
        assert resp.status_code == 200, (
            f"GET incident failed: HTTP {resp.status_code} - {resp.text}"
        )
        last_incident = resp.json()
        if last_incident.get("status") == target_status:
            return last_incident
        time.sleep(0.5)

    last_status = last_incident.get("status") if last_incident else "N/A"
    last_timeline = last_incident.get("timeline") if last_incident else "N/A"
    raise AssertionError(
        f"Timed out after {timeout_s}s waiting for status '{target_status}'. "
        f"Last seen status: '{last_status}'. Timeline: {last_timeline}"
    )


def test_happy_path_incident_response(client):
    # (a) Trigger a new incident.
    resp = client.post("/api/v1/incidents/trigger", json=ALERT_PAYLOAD)
    assert resp.status_code == 200, f"Trigger failed: HTTP {resp.status_code} - {resp.text}"
    incident = resp.json()

    # (b) The response must carry an incident id.
    incident_id = incident.get("id")
    assert incident_id, f"No incident id in trigger response: {incident}"

    # (c) Poll until the AI reaches the human-approval gate (30s budget).
    pending = _poll_for_status(client, incident_id, "pending_approval", timeout_s=30)

    # (d) It should have produced a diagnosis, a remediation plan, and one
    #     timeline entry per pipeline node up to synthesis (>= 4).
    assert pending.get("rca"), "Expected a root-cause analysis (rca) on the incident"
    assert pending.get("suggested_action"), "Expected a suggested remediation action"
    timeline = pending.get("timeline") or []
    assert len(timeline) >= 4, (
        f"Expected at least 4 timeline entries (one per node), got "
        f"{len(timeline)}: {timeline}"
    )

    # (e) Approve the proposed remediation.
    approve_resp = client.post(
        f"/api/v1/incidents/{incident_id}/approve",
        json={
            "approved": True,
            "operator_id": "smoke-test",
            "rejection_reason": None,
        },
    )
    assert approve_resp.status_code == 200, (
        f"Approve failed: HTTP {approve_resp.status_code} - {approve_resp.text}"
    )

    # (f) Poll until the remediation has run to completion (15s budget).
    completed = _poll_for_status(client, incident_id, "completed", timeout_s=15)

    # (g) The action node must have recorded an execution/remediation log.
    assert completed.get("remediation_log"), (
        "Expected a remediation_log (action_node execution log) on the completed incident"
    )
