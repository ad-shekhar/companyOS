"""Integrations router — Slack, GitHub, PagerDuty status and test endpoints."""
import logging
import httpx
from fastapi import APIRouter
from pydantic import BaseModel
from src.config import settings

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/integrations", tags=["integrations"])


class SlackTestPayload(BaseModel):
    message: str = "👋 CompanyOS integration test — everything is working!"


@router.get("/status", summary="Get status of all configured integrations")
def integration_status():
    """Returns which integrations are configured and their status."""
    return {
        "slack": {
            "configured": bool(settings.SLACK_WEBHOOK_URL or settings.SLACK_BOT_TOKEN),
            "type": "bot_token" if settings.SLACK_BOT_TOKEN else "webhook" if settings.SLACK_WEBHOOK_URL else "not_configured",
            "description": "Post incident notifications to Slack channels",
        },
        "github": {
            "configured": bool(settings.GITHUB_TOKEN),
            "org": settings.GITHUB_ORG or "not_set",
            "description": "Enrich incidents with related GitHub issues",
        },
        "pagerduty": {
            "configured": bool(settings.PAGERDUTY_KEY),
            "description": "Sync incidents with PagerDuty on-call schedules",
        },
    }


@router.post("/slack/test", summary="Send a test message to configured Slack webhook")
def test_slack(payload: SlackTestPayload):
    """Sends a test message to the configured Slack webhook URL."""
    if not settings.SLACK_WEBHOOK_URL:
        return {"status": "skipped", "message": "SLACK_WEBHOOK_URL not configured in backend/.env"}

    try:
        response = httpx.post(
            settings.SLACK_WEBHOOK_URL,
            json={"text": payload.message},
            timeout=10
        )
        if response.status_code == 200:
            return {"status": "success", "message": "Test message delivered to Slack!"}
        else:
            return {"status": "error", "message": f"Slack responded with status {response.status_code}"}
    except Exception as e:
        logger.error(f"Slack test failed: {e}")
        return {"status": "error", "message": str(e)}


@router.post("/pagerduty/test", summary="Test PagerDuty integration")
def test_pagerduty():
    """Validates PagerDuty API key configuration."""
    if not settings.PAGERDUTY_KEY:
        return {"status": "skipped", "message": "PAGERDUTY_KEY not configured in backend/.env"}
    return {"status": "configured", "message": "PagerDuty key is set. Events will be triggered on critical incidents."}
