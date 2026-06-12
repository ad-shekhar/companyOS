import os
import yaml
import logging
from typing import Dict, Any, Optional, List

logger = logging.getLogger(__name__)

class WorkflowRegistry:
    def __init__(self, workflows_dir: Optional[str] = None):
        if not workflows_dir:
            # Resolve relative to this file
            base_dir = os.path.dirname(os.path.abspath(__file__))
            workflows_dir = os.path.join(base_dir, "workflows")
        
        self.workflows_dir = workflows_dir
        self.workflows: Dict[str, Dict[str, Any]] = {}
        self.load_workflows()

    def load_workflows(self):
        self.workflows = {}
        if not os.path.exists(self.workflows_dir):
            logger.warning(f"Workflows directory {self.workflows_dir} does not exist. Creating default directory.")
            os.makedirs(self.workflows_dir, exist_ok=True)
            return

        for filename in os.listdir(self.workflows_dir):
            if filename.endswith((".yaml", ".yml")):
                filepath = os.path.join(self.workflows_dir, filename)
                try:
                    with open(filepath, "r", encoding="utf-8") as f:
                        data = yaml.safe_load(f)
                        if data and "workflow" in data and "id" in data["workflow"]:
                            workflow_data = data["workflow"]
                            workflow_id = workflow_data["id"]
                            self.workflows[workflow_id] = workflow_data
                            logger.info(f"Loaded workflow '{workflow_id}' from {filename}")
                except Exception as e:
                    logger.error(f"Failed to load workflow config {filepath}: {e}")

    def get_workflow(self, workflow_id: str) -> Optional[Dict[str, Any]]:
        return self.workflows.get(workflow_id)

    def list_workflows(self) -> List[Dict[str, Any]]:
        return list(self.workflows.values())

    def match_workflow(self, source: str, event_name: str) -> Optional[Dict[str, Any]]:
        """Find a workflow configuration matching trigger_rule."""
        for workflow in self.workflows.values():
            trigger = workflow.get("trigger_rule", {})
            tr_source = trigger.get("source")
            tr_match = trigger.get("event_match")
            if tr_source == source:
                if tr_match == "*" or tr_match == event_name:
                    return workflow
        return None

# Singleton instance
workflow_registry = WorkflowRegistry()
