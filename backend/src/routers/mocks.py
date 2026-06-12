"""Developer Mocks router — exposes simulated JSON payloads for external systems (Jira, GitHub, Slack, Datadog) to run and debug locally for free."""
import logging
from typing import Dict, Any, List
from fastapi import APIRouter

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/mocks", tags=["mocks"])


@router.get("/github/issues", summary="Mock GitHub issues list for a service")
def get_mock_github_issues(service: str = "user-profile-service"):
    """Returns simulated GitHub issue items."""
    return {
        "service": service,
        "items": [
            {
                "id": 109283,
                "number": 143,
                "title": f"Memory leak identified in {service} session handler",
                "html_url": "https://github.com/companyos/services/issues/143",
                "state": "open",
                "user": {"login": "octocat"},
                "created_at": "2026-06-10T12:00:00Z"
            },
            {
                "id": 982312,
                "number": 82,
                "title": f"Config parsing logic crash in {service} on environment switch",
                "html_url": "https://github.com/companyos/services/issues/82",
                "state": "closed",
                "user": {"login": "sre-lead"},
                "created_at": "2026-06-05T09:30:00Z"
            }
        ]
    }


@router.get("/jira/issues", summary="Mock Jira ticket JQL search results")
def get_mock_jira_tickets(service: str = "user-profile-service"):
    """Returns simulated Jira tickets matching a JQL query."""
    return {
        "total": 2,
        "issues": [
            {
                "key": "OPS-842",
                "fields": {
                    "summary": f"Intermittent latency spikes on {service} downstream calls",
                    "status": {"name": "In Progress"},
                    "priority": {"name": "High"},
                    "assignee": {"displayName": "Sarah Jenkins"}
                }
            },
            {
                "key": "OPS-901",
                "fields": {
                    "summary": f"Exhaustion of connection pools on {service} during cron calculations",
                    "status": {"name": "Backlog"},
                    "priority": {"name": "Critical"},
                    "assignee": {"displayName": "Alex Rivera"}
                }
            }
        ]
    }


@router.get("/slack/messages", summary="Mock Slack message search logs")
def get_mock_slack_messages(service: str = "user-profile-service"):
    """Returns simulated Slack message feeds matching service name."""
    return {
        "ok": True,
        "messages": {
            "matches": [
                {
                    "username": "Dave (SRE)",
                    "text": f"Heads up, I'm seeing connection spikes in `{service}` after the database maintenance window.",
                    "channel": {"name": "ops-alerts"},
                    "permalink": "https://company.slack.com/archives/C123/p12345"
                },
                {
                    "username": "Alice (Backend)",
                    "text": f"Wait, did we deploy the new session pool parameters in `{service}`? That might be causing connection leaks.",
                    "channel": {"name": "ops-alerts"},
                    "permalink": "https://company.slack.com/archives/C123/p12346"
                }
            ]
        }
    }


@router.get("/prometheus/metrics", summary="Mock Prometheus metric snapshots")
def get_mock_prometheus_metrics(service: str = "user-profile-service"):
    """Returns simulated CPU and memory metrics from Prometheus."""
    return {
        "status": "success",
        "service": service,
        "metrics": {
            "node_cpu_utilization": {"val": "84.2%", "status": "Warning"},
            "container_memory_usage_bytes": {"val": "92.5%", "status": "Critical"},
            "go_memstats_alloc_bytes": {"val": "245MB", "status": "Normal"},
            "http_requests_total": {"val": "12,450 req/sec", "status": "Normal"},
            "http_request_duration_seconds_p95": {"val": "320ms", "status": "Warning"}
        }
    }
