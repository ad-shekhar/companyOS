import httpx
import logging
from typing import Dict, Any
from src.config import settings
from src.connectors.base import BaseConnector

logger = logging.getLogger(__name__)

class SlackConnector(BaseConnector):
    @property
    def name(self) -> str:
        return "slack"

    def is_configured(self) -> bool:
        return bool(settings.SLACK_BOT_TOKEN)

    def fetch_context(self, service: str, alert_title: str, alert_description: str) -> Dict[str, Any]:
        if not self.is_configured():
            logger.info("Slack Connector not configured. Returning rich mock data.")
            mock_messages = [
                {
                    "user": "Dave (SRE)",
                    "text": f"Heads up, I'm seeing connection spikes in `{service}` after the database maintenance window.",
                    "timestamp": "10 mins ago"
                },
                {
                    "user": "Alice (Backend)",
                    "text": f"Wait, did we deploy the new session pool parameters in `{service}`? That might be causing connection leaks.",
                    "timestamp": "8 mins ago"
                }
            ]
            markdown = "**Recent Slack Discussion (Mock #ops-alerts):**\n"
            for msg in mock_messages:
                markdown += f"- **{msg['user']}** ({msg['timestamp']}): \"{msg['text']}\"\n"
            return {
                "configured": False,
                "context_markdown": markdown,
                "raw_data": {"messages": mock_messages}
            }

        try:
            # Slack API request to search or fetch conversation logs
            # We look for general alerts channels. Let's fetch history if we can.
            # Using standard Slack search API: search.messages
            url = "https://slack.com/api/search.messages"
            headers = {"Authorization": f"Bearer {settings.SLACK_BOT_TOKEN}"}
            query = f"{service} state:unresolved"
            
            resp = httpx.get(
                url,
                params={"query": query, "count": 3},
                headers=headers,
                timeout=8
            )
            
            if resp.status_code == 200 and resp.json().get("ok"):
                matches = resp.json().get("messages", {}).get("matches", [])
                if matches:
                    markdown = "**Recent Slack Discussions:**\n"
                    messages = []
                    for match in matches[:3]:
                        user = match.get("username", match.get("user", "Someone"))
                        text = match.get("text", "")
                        chan = match.get("channel", {}).get("name", "channel")
                        permalink = match.get("permalink", "#")
                        
                        markdown += f"- [**{user}** in #{chan}]({permalink}): \"{text[:120]}...\"\n"
                        messages.append({"user": user, "text": text, "channel": chan})
                    return {
                        "configured": True,
                        "context_markdown": markdown,
                        "raw_data": {"messages": messages}
                    }
            return {
                "configured": True,
                "context_markdown": "No recent Slack discussions found regarding service.",
                "raw_data": {"messages": []}
            }
        except Exception as e:
            logger.warning(f"Slack context search failed: {e}")
            return {
                "configured": True,
                "error": str(e),
                "context_markdown": "Failed to fetch Slack discussions.",
                "raw_data": {}
            }
