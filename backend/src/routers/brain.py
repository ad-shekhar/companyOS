"""Brain ingestion router — handles text, URL, and file ingestion into the Knowledge Brain."""
import logging
from typing import Optional
from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel, Field
from src.database.vector_db import vector_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/brain", tags=["brain"])


class IngestTextPayload(BaseModel):
    title: str = Field(..., example="Redis Memory Management Runbook")
    content: str = Field(..., example="When Redis memory usage exceeds 90%...")
    source_type: str = Field(default="manual", example="runbook")
    source_url: str = Field(default="", example="https://confluence.company.com/redis-runbook")


class IngestUrlPayload(BaseModel):
    url: str = Field(..., example="https://redis.io/docs/manual/eviction/")
    title: Optional[str] = Field(default="", example="Redis Eviction Policies")


@router.post("/ingest/text", summary="Ingest raw text or runbook into the Knowledge Brain")
def ingest_text(payload: IngestTextPayload):
    """Chunk and embed raw text (runbooks, SOPs, documentation) into the brain."""
    if len(payload.content.strip()) < 20:
        raise HTTPException(status_code=422, detail="Content too short (min 20 characters).")
    try:
        result = vector_db.ingest_text(
            title=payload.title,
            content=payload.content,
            source_type=payload.source_type,
            source_url=payload.source_url,
        )
        return {"status": "success", "message": f"Ingested '{result['title']}' as {result['chunks']} chunks.", **result}
    except Exception as e:
        logger.error(f"Text ingestion error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/ingest/url", summary="Crawl a URL and ingest its content into the Knowledge Brain")
def ingest_url(payload: IngestUrlPayload):
    """Fetch a URL, extract its text content, chunk and embed it."""
    try:
        result = vector_db.ingest_url(url=payload.url, title=payload.title or "")
        return {"status": "success", "message": f"Crawled and ingested '{result['title']}' as {result['chunks']} chunks.", **result}
    except Exception as e:
        logger.error(f"URL ingestion error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to ingest URL: {str(e)}")


@router.post("/ingest/file", summary="Upload a PDF or Markdown file into the Knowledge Brain")
def ingest_file(file: UploadFile = File(...)):
    """Upload and ingest a PDF, Markdown, or text file."""
    allowed = {".pdf", ".md", ".txt"}
    ext = "." + file.filename.split(".")[-1].lower() if "." in file.filename else ""
    if ext not in allowed:
        raise HTTPException(status_code=422, detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(allowed)}")

    try:
        file_bytes = file.file.read()
        if len(file_bytes) > 10 * 1024 * 1024:  # 10MB limit
            raise HTTPException(status_code=413, detail="File too large. Maximum size is 10MB.")
        result = vector_db.ingest_file(file_bytes=file_bytes, filename=file.filename)
        return {"status": "success", "message": f"Ingested '{result['title']}' as {result['chunks']} chunks.", **result}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"File ingestion error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/documents", summary="List all documents in the Knowledge Brain")
def list_documents():
    """Returns all ingested documents (first chunk metadata per document)."""
    docs = vector_db.list_documents()
    stats = vector_db.get_brain_stats()
    return {"documents": docs, "stats": stats}


@router.delete("/documents/{doc_id}", summary="Delete a document from the Knowledge Brain")
def delete_document(doc_id: str):
    """Remove all chunks of a document from the knowledge brain."""
    success = vector_db.delete_document(doc_id)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to delete document.")
    return {"status": "success", "message": f"Document {doc_id} deleted from Knowledge Brain."}


@router.get("/stats", summary="Get Knowledge Brain statistics")
def brain_stats():
    """Returns statistics about the knowledge brain collections."""
    return vector_db.get_brain_stats()
