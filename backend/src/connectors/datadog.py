import httpx
import logging
import time
from typing import Dict, Any
from src.config import settings
from src.connectors.base import BaseConnector

logger = logging.getLogger(__name__)

class DatadogConnector(BaseConnector):
    @property
    def name(self) -> str:
        return "datadog"

    def is_configured(self) -> bool:
        return bool(settings.DATADOG_API_KEY and settings.DATADOG_APP_KEY)

    def fetch_context(self, service: str, alert_title: str, alert_description: str) -> Dict[str, Any]:
        if not self.is_configured():
            logger.info("Datadog Connector not configured. Returning rich mock telemetry.")
            # Tailor mock metrics based on alert keywords
            is_oom = "oom" in alert_title.lower() or "memory" in alert_title.lower()
            is_pool = "pool" in alert_title.lower() or "connection" in alert_title.lower()
            
            metrics = {
                "cpu_utilization": "42.5%" if is_oom or is_pool else "91.2%",
                "memory_utilization": "96.4% (Critical)" if is_oom else "74.1%",
                "active_connections": "150 (Pool Limit: 150)" if is_pool else "24",
                "request_latency_p95": "450ms" if is_pool else "120ms",
                "error_rate_5xx": "8.5%"
            }
            
            markdown = "**Telemetry snapshots (Mock Datadog Metrics):**\n"
            for k, v in metrics.items():
                name_pretty = k.replace("_", " ").title()
                markdown += f"- **{name_pretty}**: `{v}`\n"
            return {
                "configured": False,
                "context_markdown": markdown,
                "raw_data": {"metrics": metrics}
            }

        try:
            # Query Datadog API for snapshot metrics
            # Using point query: query active metric streams for the target service tag
            current_time = int(time.time())
            from_time = current_time - 3600
            
            # Simple CPU/Memory query filter by service name
            query = f"avg:system.cpu.user{{service:{service}}}.rollup(avg, 60)"
            url = "https://api.datadoghq.com/api/v1/query"
            
            headers = {
                "DD-API-KEY": settings.DATADOG_API_KEY,
                "DD-APPLICATION-KEY": settings.DATADOG_APP_KEY,
                "Accept": "application/json"
            }
            
            resp = httpx.get(
                url,
                params={"from": from_time, "to": current_time, "query": query},
                headers=headers,
                timeout=8
            )
            
            if resp.status_code == 200:
                series = resp.json().get("series", [])
                cpu_val = "N/A"
                if series and series[0].get("pointlist"):
                    # Get last point value
                    cpu_val = f"{round(series[0]['pointlist'][-1][1], 1)}%"
                
                metrics = {
                    "cpu_utilization": cpu_val,
                    "query_ran": query
                }
                
                markdown = f"**Telemetry snapshots (Datadog Metrics):**\n- CPU: `{cpu_val}`\n"
                return {
                    "configured": True,
                    "context_markdown": markdown,
                    "raw_data": {"metrics": metrics}
                }
                
            return {
                "configured": True,
                "context_markdown": "Datadog connection active; query yielded no service metrics.",
                "raw_data": {}
            }
        except Exception as e:
            logger.warning(f"Datadog query failed: {e}")
            return {
                "configured": True,
                "error": str(e),
                "context_markdown": "Failed to fetch Datadog telemetry.",
                "raw_data": {}
            }
