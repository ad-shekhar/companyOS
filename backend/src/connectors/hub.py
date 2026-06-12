import logging
from typing import Dict, Any, List
from src.connectors.base import BaseConnector
from src.connectors.github import GitHubConnector
from src.connectors.jira import JiraConnector
from src.connectors.slack import SlackConnector
from src.connectors.prometheus import PrometheusConnector
from src.connectors.datadog import DatadogConnector

logger = logging.getLogger(__name__)

class ConnectorHub:
    def __init__(self):
        self.connectors: List[BaseConnector] = [
            GitHubConnector(),
            JiraConnector(),
            SlackConnector(),
            PrometheusConnector(),
            DatadogConnector()
        ]

    def fetch_all_context(self, service: str, alert_title: str, alert_description: str) -> Dict[str, Any]:
        """Runs all registered connectors and aggregates their results into unified formats."""
        markdown_blocks = []
        raw_results = {}
        configured_count = 0

        for conn in self.connectors:
            try:
                res = conn.fetch_context(service, alert_title, alert_description)
                name = conn.name
                
                if res.get("configured", False):
                    configured_count += 1
                
                markdown_blocks.append(res.get("context_markdown", ""))
                raw_results[name] = res.get("raw_data", {})
            except Exception as e:
                logger.error(f"Connector {conn.name} failed: {e}")

        # Join the markdown contexts
        full_markdown = "\n\n".join([b for b in markdown_blocks if b])
        
        return {
            "markdown": full_markdown,
            "raw": raw_results,
            "configured_count": configured_count,
            "total_count": len(self.connectors)
        }

connector_hub = ConnectorHub()
