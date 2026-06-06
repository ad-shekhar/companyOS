import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    GEMINI_API_KEY: str = ""
    QDRANT_URL: str = "http://localhost:6333"
    QDRANT_API_KEY: str = ""
    USE_LOCAL_QDRANT: bool = True  # If true, runs Qdrant in-memory or in a local directory if QDRANT_URL is unavailable
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

settings = Settings()
