import httpx
import logging
from typing import Dict, Any
from src.config import settings
from src.connectors.base import BaseConnector

logger = logging.getLogger(__name__)

class GitHubConnector(BaseConnector):
    @property
    def name(self) -> str:
        return "github"

    def is_configured(self) -> bool:
        return bool(settings.GITHUB_TOKEN and settings.GITHUB_ORG)

    def fetch_context(self, service: str, alert_title: str, alert_description: str) -> Dict[str, Any]:
        if not self.is_configured():
            logger.info("GitHub Connector not configured. Returning rich mock data.")
            mock_issues = [
                {
                    "title": f"Memory leak identified in {service} session handler",
                    "html_url": "https://github.com/companyos/services/issues/143",
                    "state": "open",
                    "number": 143
                },
                {
                    "title": f"Config parsing logic crash in {service} on environment switch",
                    "html_url": "https://github.com/companyos/services/issues/82",
                    "state": "closed",
                    "number": 82
                }
            ]
            markdown = "**Related GitHub Issues (Mock):**\n"
            for issue in mock_issues:
                markdown += f"- [{issue['title']}]({issue['html_url']}) [#{issue['number']}] [{issue['state']}]\n"
            return {
                "configured": False,
                "context_markdown": markdown,
                "raw_data": {"issues": mock_issues}
            }

        try:
            clean_service = service.replace("-service", "").replace("-", " ")
            query = f"repo:{settings.GITHUB_ORG}/services {clean_service} {alert_title[:40]} in:title,body state:open"
            url = "https://api.github.com/search/issues"
            resp = httpx.get(
                url,
                params={"q": query, "per_page": 3},
                headers={
                    "Authorization": f"Bearer {settings.GITHUB_TOKEN}",
                    "Accept": "application/vnd.github+json",
                },
                timeout=8
            )
            if resp.status_code == 200:
                items = resp.json().get("items", [])
                if items:
                    markdown = "**Related GitHub Issues:**\n"
                    for item in items[:3]:
                        markdown += f"- [{item['title']}]({item['html_url']}) [#{item['number']}] [{item['state']}]\n"
                    return {
                        "configured": True,
                        "context_markdown": markdown,
                        "raw_data": {"issues": items[:3]}
                    }
            return {
                "configured": True,
                "context_markdown": "No matching GitHub issues found.",
                "raw_data": {"issues": []}
            }
        except Exception as e:
            logger.warning(f"GitHub connection failed: {e}")
            return {
                "configured": True,
                "error": str(e),
                "context_markdown": "Failed to fetch GitHub issues.",
                "raw_data": {}
            }
