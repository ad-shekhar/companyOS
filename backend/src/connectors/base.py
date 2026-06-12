from typing import Dict, Any

class BaseConnector:
    @property
    def name(self) -> str:
        """The identifier name of the connector."""
        raise NotImplementedError

    def is_configured(self) -> bool:
        """Checks if the connector has valid configurations/tokens."""
        raise NotImplementedError

    def fetch_context(self, service: str, alert_title: str, alert_description: str) -> Dict[str, Any]:
        """Fetches enrichment metadata to inject into the triage workflow."""
        raise NotImplementedError
