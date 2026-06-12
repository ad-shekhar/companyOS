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


@router.post("/slack/test", summary="Send a test message to Slack via Webhook or Bot Token")
def test_slack(payload: SlackTestPayload):
    """Sends a test message to a Slack channel using the Bot Token or Webhook."""
    # 1. Try testing via Bot Token
    if settings.SLACK_BOT_TOKEN:
        try:
            headers = {
                "Authorization": f"Bearer {settings.SLACK_BOT_TOKEN}",
                "Content-Type": "application/json; charset=utf-8"
            }
            # Fetch channels
            list_url = "https://slack.com/api/conversations.list"
            list_resp = httpx.get(list_url, headers=headers, timeout=8)
            
            if list_resp.status_code == 200 and list_resp.json().get("ok"):
                channels = list_resp.json().get("channels", [])
                if channels:
                    # Pick first public channel, preferring common ones
                    target_chan = channels[0]
                    for chan in channels:
                        if chan.get("name") in ("general", "random", "ops-alerts", "alerts"):
                            target_chan = chan
                            break
                            
                    chan_id = target_chan["id"]
                    chan_name = target_chan["name"]
                    
                    # Join the channel first to ensure the bot has permission to post
                    join_url = "https://slack.com/api/conversations.join"
                    httpx.post(join_url, headers=headers, json={"channel": chan_id}, timeout=8)
                    
                    post_url = "https://slack.com/api/chat.postMessage"
                    post_resp = httpx.post(
                        post_url,
                        headers=headers,
                        json={"channel": chan_id, "text": payload.message},
                        timeout=8
                    )
                    
                    if post_resp.status_code == 200 and post_resp.json().get("ok"):
                        return {"status": "success", "message": f"Test message posted to #{chan_name}!"}
                    else:
                        err = post_resp.json().get("error", "unknown_error")
                        return {"status": "error", "message": f"Post failed: {err}"}
                else:
                    return {"status": "error", "message": "No public channels found to post to."}
            else:
                err = list_resp.json().get("error", "unknown_error")
                return {"status": "error", "message": f"List channels failed: {err}"}
        except Exception as e:
            logger.error(f"Slack Bot test failed: {e}")
            return {"status": "error", "message": f"Slack Bot error: {str(e)}"}

    # 2. Fallback to Webhook
    if settings.SLACK_WEBHOOK_URL:
        try:
            response = httpx.post(
                settings.SLACK_WEBHOOK_URL,
                json={"text": payload.message},
                timeout=10
            )
            if response.status_code == 200:
                return {"status": "success", "message": "Test message delivered to Slack Webhook!"}
            else:
                return {"status": "error", "message": f"Slack Webhook responded with status {response.status_code}"}
        except Exception as e:
            logger.error(f"Slack Webhook test failed: {e}")
            return {"status": "error", "message": str(e)}

    return {"status": "skipped", "message": "Neither SLACK_BOT_TOKEN nor SLACK_WEBHOOK_URL is configured."}


@router.post("/pagerduty/test", summary="Test PagerDuty integration")
def test_pagerduty():
    """Validates PagerDuty API key configuration."""
    if not settings.PAGERDUTY_KEY:
        return {"status": "skipped", "message": "PAGERDUTY_KEY not configured in backend/.env"}
    return {"status": "configured", "message": "PagerDuty key is set. Events will be triggered on critical incidents."}
