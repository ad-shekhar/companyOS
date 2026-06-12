import httpx
import logging
from typing import Dict, Any
from src.config import settings
from src.connectors.base import BaseConnector

logger = logging.getLogger(__name__)

class JiraConnector(BaseConnector):
    @property
    def name(self) -> str:
        return "jira"

    def is_configured(self) -> bool:
        return bool(settings.JIRA_API_TOKEN and settings.JIRA_EMAIL and settings.JIRA_DOMAIN)

    def fetch_context(self, service: str, alert_title: str, alert_description: str) -> Dict[str, Any]:
        if not self.is_configured():
            logger.info("Jira Connector not configured. Returning rich mock data.")
            mock_tickets = [
                {
                    "key": "OPS-842",
                    "summary": f"Intermittent latency spikes on {service} downstream calls",
                    "status": "In Progress",
                    "assignee": "Sarah Jenkins",
                    "priority": "High"
                },
                {
                    "key": "OPS-901",
                    "summary": f"Exhaustion of connection pools on {service} during cron calculations",
                    "status": "Backlog",
                    "assignee": "Alex Rivera",
                    "priority": "Critical"
                }
            ]
            markdown = "**Related Jira Tickets (Mock):**\n"
            for t in mock_tickets:
                markdown += f"- [{t['key']}: {t['summary']}](https://company.atlassian.net/browse/{t['key']}) | Status: *{t['status']}* | Assignee: *{t['assignee']}*\n"
            return {
                "configured": False,
                "context_markdown": markdown,
                "raw_data": {"tickets": mock_tickets}
            }

        try:
            domain = settings.JIRA_DOMAIN
            email = settings.JIRA_EMAIL
            token = settings.JIRA_API_TOKEN
            
            clean_service = service.replace("-service", "").replace("-", " ")
            jql = f'text ~ "{clean_service}" AND statusCategory != Done ORDER BY created DESC'
            url = f"https://{domain}.atlassian.net/rest/api/3/search/jql"
            
            # Simple auth
            auth = (email, token)
            
            resp = httpx.get(
                url,
                params={"jql": jql, "maxResults": 2},
                auth=auth,
                headers={"Accept": "application/json"},
                timeout=8
            )
            
            if resp.status_code == 200:
                issues = resp.json().get("issues", [])
                if issues:
                    markdown = "**Related Jira Tickets:**\n"
                    tickets = []
                    for issue in issues[:2]:
                        fields = issue.get("fields", {})
                        key = issue.get("key")
                        summary = fields.get("summary", "No summary")
                        status = fields.get("status", {}).get("name", "Unknown")
                        assignee = fields.get("assignee")
                        assignee_name = assignee.get("displayName") if assignee else "Unassigned"
                        
                        markdown += f"- [{key}: {summary}](https://{domain}.atlassian.net/browse/{key}) | Status: *{status}* | Assignee: *{assignee_name}*\n"
                        tickets.append({
                            "key": key,
                            "summary": summary,
                            "status": status,
                            "assignee": assignee_name
                        })
                    return {
                        "configured": True,
                        "context_markdown": markdown,
                        "raw_data": {"tickets": tickets}
                    }
            return {
                "configured": True,
                "context_markdown": "No open Jira issues found matching service query.",
                "raw_data": {"tickets": []}
            }
        except Exception as e:
            logger.warning(f"Jira query failed: {e}")
            return {
                "configured": True,
                "error": str(e),
                "context_markdown": "Failed to fetch Jira issues.",
                "raw_data": {}
            }
