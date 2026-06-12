import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    # Core AI
    GEMINI_API_KEY: str = ""
    
    # Qdrant Vector DB
    QDRANT_URL: str = "http://localhost:6333"
    QDRANT_API_KEY: str = ""
    USE_LOCAL_QDRANT: bool = True
    
    # Qdrant Collection Names
    INCIDENTS_COLLECTION: str = "past_incidents"
    BRAIN_COLLECTION: str = "knowledge_brain"
    
    # Integrations
    SLACK_WEBHOOK_URL: str = ""
    SLACK_BOT_TOKEN: str = ""
    SLACK_TEAM_ID: str = ""
    GITHUB_TOKEN: str = ""
    GITHUB_ORG: str = ""
    PAGERDUTY_KEY: str = ""
    
    # Jira Integration
    JIRA_API_TOKEN: str = ""
    JIRA_EMAIL: str = ""
    JIRA_DOMAIN: str = ""
    
    # Datadog Integration
    DATADOG_API_KEY: str = ""
    DATADOG_APP_KEY: str = ""
    
    # Prometheus Integration (100% Free & Open Source)
    PROMETHEUS_URL: str = "http://localhost:9090"
    
    # Persistence
    SQLITE_DB_PATH: str = "./companyos.db"
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

settings = Settings()
