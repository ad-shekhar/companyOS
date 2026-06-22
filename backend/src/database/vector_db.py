import logging
import uuid
import hashlib
from typing import List, Dict, Any, Optional
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams, Filter, FieldCondition, MatchValue
from src.config import settings

logger = logging.getLogger(__name__)

DIMENSION = 768


class DummyEmbedder:
    def __init__(self, dimension: int = DIMENSION):
        self.dimension = dimension

    def embed_query(self, text: str) -> List[float]:
        h = hashlib.sha256(text.encode('utf-8')).digest()
        vec = []
        for i in range(self.dimension):
            idx = (i * 7) % len(h)
            val = (h[idx] / 128.0) - 1.0
            vec.append(val)
        norm = sum(x * x for x in vec) ** 0.5
        return [x / (norm or 1.0) for x in vec]

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        return [self.embed_query(t) for t in texts]


class VectorDB:
    def __init__(self):
        self.incidents_collection = settings.INCIDENTS_COLLECTION
        self.brain_collection = settings.BRAIN_COLLECTION
        self.client: Optional[QdrantClient] = None
        self.embeddings = None
        self.dimension = DIMENSION
        # True only when real (semantic) embeddings are active. With the hash-based
        # DummyEmbedder, similarity scores are NOT meaningful, so consumers must not
        # gate decisions on _score in that mode.
        self.semantic_embeddings = False

        # Initialize Embeddings
        if settings.GEMINI_API_KEY:
            try:
                from langchain_google_genai import GoogleGenerativeAIEmbeddings
                embedder = GoogleGenerativeAIEmbeddings(
                    model="models/gemini-embedding-001",
                    google_api_key=settings.GEMINI_API_KEY,
                    # Pin to 768 dims to match the Qdrant collections (model defaults to 3072).
                    output_dimensionality=self.dimension,
                )
                # Test the embedder with a short probe to detect API errors early
                embedder.embed_query("test")
                self.embeddings = embedder
                self.semantic_embeddings = True
                logger.info("Initialized Google Gemini gemini-embedding-001 Embeddings (768-dim).")
            except Exception as e:
                logger.warning(f"Gemini Embeddings not available ({type(e).__name__}: {str(e)[:80]}). Using local DummyEmbedder.")
                self.embeddings = DummyEmbedder(self.dimension)
        else:
            logger.warning("GEMINI_API_KEY not found. Using local DummyEmbedder.")
            self.embeddings = DummyEmbedder(self.dimension)

        self._init_qdrant()

    def _init_qdrant(self):
        if not settings.USE_LOCAL_QDRANT:
            try:
                self.client = QdrantClient(
                    url=settings.QDRANT_URL,
                    api_key=settings.QDRANT_API_KEY,
                    timeout=5
                )
                self.client.get_collections()
                logger.info(f"Connected to remote Qdrant at {settings.QDRANT_URL}")
                return
            except Exception as e:
                logger.warning(f"Could not connect to Qdrant at {settings.QDRANT_URL}: {e}. Falling back to local.")

        try:
            import os
            os.makedirs("./qdrant_db", exist_ok=True)
            self.client = QdrantClient(path="./qdrant_db")
            logger.info("Initialized local disk-based Qdrant database at ./qdrant_db")
        except Exception as e:
            logger.error(f"Failed to initialize local Qdrant db: {e}. Falling back to in-memory.")
            self.client = QdrantClient(location=":memory:")

    def _ensure_collection(self, name: str):
        """Create a collection if it doesn't exist."""
        collections = self.client.get_collections().collections
        if not any(c.name == name for c in collections):
            logger.info(f"Creating collection '{name}'...")
            self.client.create_collection(
                collection_name=name,
                vectors_config=VectorParams(size=self.dimension, distance=Distance.COSINE)
            )

    def setup_and_seed(self):
        """Initialize both collections and seed incidents if needed."""
        self._ensure_collection(self.incidents_collection)
        self._ensure_collection(self.brain_collection)
        self._ensure_collection("negative_signals")

        # Check if incidents are already seeded
        count = self.client.count(self.incidents_collection).count
        if count == 0:
            self._seed_incidents()
        else:
            logger.info(f"Collection '{self.incidents_collection}' already has {count} documents. Skipping seed.")

    def _seed_incidents(self):
        logger.info("Seeding past incidents database...")
        mock_incidents = [
            {
                "title": "Database connection pool exhausted on service: user-profile-service",
                "description": "CRITICAL: Database connection pool exhausted on service: user-profile-service. High rate of 500 internal server errors on user profile GET endpoints.",
                "rca": "A connection leak was identified in `/v1/users/profile` endpoint where session context manager did not yield connection back to the pool because of a missing finally block inside a nested asynchronous call.",
                "remediation_plan": "1. Restart `user-profile-service` pods to clear active leaks.\n2. Apply hot-fix to wrap session handler in try-finally.",
                "service": "user-profile-service",
                "severity": "CRITICAL",
                "source_type": "seeded_incident",
            },
            {
                "title": "Redis memory usage exceeded 95% on cache-redis-0",
                "description": "WARNING: Redis memory usage exceeded 95% on cache-redis-0. Cache evicted warnings and latency spike on token validation.",
                "rca": "Session tokens generated by auth-service did not have an expiration TTL set. They accumulated indefinitely in redis db 0 causing memory exhaustion.",
                "remediation_plan": "1. Execute Redis command to apply 3600s TTL to all matching session tokens.\n2. Deploy auth-service hot-fix `SESSION_TTL=3600` config.",
                "service": "auth-service",
                "severity": "HIGH",
                "source_type": "seeded_incident",
            },
            {
                "title": "Pod billing-service OOMKilled",
                "description": "CRITICAL: Pod billing-service-5c8f8d9b-x2k9s OOMKilled. Container terminated with exit code 137 (Out of Memory).",
                "rca": "Memory limits in Kubernetes deployment manifest was set too low (256MB) while the JVM heap size defaults to a higher ratio, causing container memory ceiling breach during invoice calculation runs.",
                "remediation_plan": "1. Increase memory limit to 1GB and request CPU to 0.5 in Helm values.\n2. Set `-XX:MaxRAMPercentage=75.0` JVM flag.",
                "service": "billing-service",
                "severity": "CRITICAL",
                "source_type": "seeded_incident",
            },
            {
                "title": "SSL Handshake Failed for gateway.orion.internal",
                "description": "CRITICAL: SSL Handshake Failed for gateway.orion.internal - Certificate Expired.",
                "rca": "DNS validation failed during the automated cert-manager Let's Encrypt cron run because the Cloudflare API token had expired, preventing creation of TXT records for DNS-01 challenge.",
                "remediation_plan": "1. Update the Cloudflare API token Secret in namespace kube-system.\n2. Trigger cert-manager rebuild: `kubectl rollout restart deployment cert-manager`.",
                "service": "api-gateway",
                "severity": "CRITICAL",
                "source_type": "seeded_incident",
            },
            {
                "title": "Stripe payment API response latency > 5000ms",
                "description": "HIGH: Stripe payment Gateway response latency > 5000ms. Checkout completions dropping.",
                "rca": "Stripe API experienced a partial regional service degradation in Stripe's US-East endpoint. Outbound connections hung in read state without socket timeout limits.",
                "remediation_plan": "1. Temporarily activate circuit breaker on checkout-service.\n2. Set outbound connection read timeout to 3000ms in payment client configuration.",
                "service": "checkout-service",
                "severity": "HIGH",
                "source_type": "seeded_incident",
            },
            # ── Past cost-optimization cleanups (history for the cost workflow) ──
            {
                "title": "Reclaimed orphaned EBS volumes in us-west-2",
                "description": "Cost cleanup: 18 unattached EBS volumes (5.1TB) idle for 60+ days were reclaimed after snapshotting, saving ~$510/month.",
                "rca": "Volumes were left behind when EC2 instances were terminated without a storage lifecycle policy, so they kept accruing charges with no workload.",
                "remediation_plan": "1. Snapshot each unattached volume for recovery safety.\n2. Delete volumes confirmed detached for >30 days.\n3. Add a scheduled Lambda to auto-flag orphaned volumes weekly.",
                "service": "aws-account-prod",
                "severity": "MEDIUM",
                "source_type": "seeded_cost_cleanup",
            },
            {
                "title": "Decommissioned idle ElastiCache nodes",
                "description": "Cost cleanup: 3 idle ElastiCache (Redis) nodes with <1% CPU for 45 days were decommissioned, saving ~$280/month.",
                "rca": "Cache cluster was over-provisioned for a workload that had since been migrated; the spare nodes were never released.",
                "remediation_plan": "1. Confirm zero active connections over a 7-day window.\n2. Take a final backup, then remove the idle nodes from the replication group.\n3. Right-size the node type to match real traffic.",
                "service": "aws-account-prod",
                "severity": "LOW",
                "source_type": "seeded_cost_cleanup",
            },
            {
                "title": "Released stopped-but-allocated EC2 + unused Elastic IPs",
                "description": "Cost cleanup: 6 stopped EC2 instances still holding EBS/EIP allocations and 4 unattached Elastic IPs were released, saving ~$190/month.",
                "rca": "Instances were stopped (not terminated) after a load test and kept reserved storage and Elastic IPs, which continue to bill while idle.",
                "remediation_plan": "1. Snapshot any data on the stopped instances' volumes.\n2. Terminate the stopped instances and release their EBS volumes.\n3. Release the unattached Elastic IPs.",
                "service": "aws-account-staging",
                "severity": "LOW",
                "source_type": "seeded_cost_cleanup",
            },
        ]

        points = []
        for incident in mock_incidents:
            text_to_embed = f"Title: {incident['title']}\nDescription: {incident['description']}"
            vector = self.embeddings.embed_query(text_to_embed)
            points.append(PointStruct(
                id=str(uuid.uuid4()),
                vector=vector,
                payload=incident
            ))

        self.client.upsert(collection_name=self.incidents_collection, points=points)
        logger.info(f"Successfully seeded {len(mock_incidents)} past incidents.")

    # ─── Search ───────────────────────────────────────────────────────────────

    def search_similar_incidents(self, alert_description: str, limit: int = 3) -> List[Dict[str, Any]]:
        """Search both incidents and knowledge_brain collections, merge and rank."""
        try:
            vector = self.embeddings.embed_query(alert_description)
            results = []

            # Search past incidents
            resp = self.client.query_points(
                collection_name=self.incidents_collection,
                query=vector,
                limit=limit,
                with_payload=True,
            )
            for h in resp.points:
                results.append({**h.payload, "_score": h.score, "_source_collection": "incidents"})

            # Search knowledge brain
            brain_count = self.client.count(self.brain_collection).count
            if brain_count > 0:
                brain_resp = self.client.query_points(
                    collection_name=self.brain_collection,
                    query=vector,
                    limit=limit,
                    with_payload=True,
                )
                for h in brain_resp.points:
                    results.append({**h.payload, "_score": h.score, "_source_collection": "brain"})

            # Sort by score descending, return top `limit`
            results.sort(key=lambda x: x.get("_score", 0), reverse=True)
            return results[:limit]

        except Exception as e:
            logger.error(f"Error searching vector DB: {e}")
            return []

    def ingest_rejection(
        self,
        alert_title: str,
        service: str,
        rejected_action: str,
        rejection_reason: str
    ):
        """Vectorize the rejected action and store in negative_signals collection."""
        try:
            import datetime
            point_id = str(uuid.uuid4())
            text_to_embed = f"Alert: {alert_title}\nService: {service}\nRejected Action: {rejected_action}\nRejection Reason: {rejection_reason}"
            vector = self.embeddings.embed_query(text_to_embed)
            payload = {
                "alert_title": alert_title,
                "service": service,
                "rejected_action": rejected_action,
                "rejection_reason": rejection_reason,
                "created_at": datetime.datetime.utcnow().isoformat() + "Z"
            }
            self.client.upsert(
                collection_name="negative_signals",
                points=[PointStruct(id=point_id, vector=vector, payload=payload)]
            )
            logger.info(f"Successfully ingested rejection vector into negative_signals for service {service}.")
        except Exception as e:
            logger.error(f"Failed to ingest rejection to Qdrant negative_signals: {e}")

    def search_similar_rejections(self, alert_description: str, limit: int = 3) -> List[Dict[str, Any]]:
        """Search similar rejections in the negative_signals collection."""
        try:
            vector = self.embeddings.embed_query(alert_description)
            resp = self.client.query_points(
                collection_name="negative_signals",
                query=vector,
                limit=limit,
                with_payload=True,
            )
            results = []
            for h in resp.points:
                results.append({**h.payload, "_score": h.score})
            return results
        except Exception as e:
            logger.error(f"Error searching negative signals: {e}")
            return []


    # ─── Knowledge Brain Ingestion ────────────────────────────────────────────

    def ingest_text(self, title: str, content: str, source_type: str = "manual", source_url: str = "") -> Dict[str, Any]:
        """Chunk text content and store in knowledge_brain collection."""
        chunks = self._chunk_text(content)
        doc_id = str(uuid.uuid4())
        points = []

        for i, chunk in enumerate(chunks):
            text_to_embed = f"Title: {title}\nContent: {chunk}"
            vector = self.embeddings.embed_query(text_to_embed)
            payload = {
                "doc_id": doc_id,
                "title": title,
                "content": chunk,
                "chunk_index": i,
                "total_chunks": len(chunks),
                "source_type": source_type,
                "source_url": source_url,
                "description": content[:200] + ("..." if len(content) > 200 else ""),
            }
            points.append(PointStruct(id=str(uuid.uuid4()), vector=vector, payload=payload))

        self.client.upsert(collection_name=self.brain_collection, points=points)
        logger.info(f"Ingested document '{title}' as {len(chunks)} chunks into knowledge_brain.")
        return {"doc_id": doc_id, "title": title, "chunks": len(chunks), "source_type": source_type}

    def ingest_url(self, url: str, title: str = "") -> Dict[str, Any]:
        """Fetch URL, extract text, and store in knowledge_brain."""
        import httpx
        from bs4 import BeautifulSoup

        try:
            response = httpx.get(url, timeout=15, follow_redirects=True,
                                 headers={"User-Agent": "Orion-Brain/1.0"})
            response.raise_for_status()
            soup = BeautifulSoup(response.text, "html.parser")

            # Remove nav, footer, script, style elements
            for tag in soup(["script", "style", "nav", "footer", "header", "aside"]):
                tag.decompose()

            text = soup.get_text(separator="\n", strip=True)
            # Clean up excessive whitespace
            lines = [l.strip() for l in text.splitlines() if l.strip()]
            content = "\n".join(lines)

            if not title:
                title_tag = soup.find("title")
                title = title_tag.get_text(strip=True) if title_tag else url

            return self.ingest_text(title=title, content=content, source_type="url", source_url=url)

        except Exception as e:
            logger.error(f"Failed to ingest URL {url}: {e}")
            raise

    def ingest_file(self, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """Ingest a PDF or Markdown file into the knowledge brain."""
        content = ""
        source_type = "file"

        if filename.lower().endswith(".pdf"):
            try:
                import fitz  # PyMuPDF
                doc = fitz.open(stream=file_bytes, filetype="pdf")
                pages = [page.get_text() for page in doc]
                content = "\n\n".join(pages)
                source_type = "pdf"
            except Exception as e:
                raise ValueError(f"Failed to parse PDF: {e}")
        elif filename.lower().endswith((".md", ".txt")):
            content = file_bytes.decode("utf-8", errors="replace")
            source_type = "markdown" if filename.endswith(".md") else "text"
        else:
            raise ValueError(f"Unsupported file type: {filename}. Supported: .pdf, .md, .txt")

        title = filename.rsplit(".", 1)[0].replace("-", " ").replace("_", " ").title()
        return self.ingest_text(title=title, content=content, source_type=source_type)

    # ─── Document Management ──────────────────────────────────────────────────

    def list_documents(self, limit: int = 100) -> List[Dict[str, Any]]:
        """List all unique documents in the knowledge brain."""
        try:
            brain_count = self.client.count(self.brain_collection).count
            if brain_count == 0:
                return []

            results, _ = self.client.scroll(
                collection_name=self.brain_collection,
                limit=limit,
                with_payload=True,
                with_vectors=False
            )

            # Group by doc_id (only return first chunk per doc)
            seen = {}
            for point in results:
                p = point.payload
                doc_id = p.get("doc_id", str(point.id))
                if doc_id not in seen and p.get("chunk_index", 0) == 0:
                    seen[doc_id] = {
                        "doc_id": doc_id,
                        "title": p.get("title", "Untitled"),
                        "source_type": p.get("source_type", "manual"),
                        "source_url": p.get("source_url", ""),
                        "total_chunks": p.get("total_chunks", 1),
                        "preview": p.get("description", p.get("content", "")[:200]),
                    }
            return list(seen.values())
        except Exception as e:
            logger.error(f"Error listing documents: {e}")
            return []

    def delete_document(self, doc_id: str) -> bool:
        """Delete all chunks belonging to a document from knowledge_brain."""
        try:
            self.client.delete(
                collection_name=self.brain_collection,
                points_selector=Filter(
                    must=[FieldCondition(key="doc_id", match=MatchValue(value=doc_id))]
                )
            )
            logger.info(f"Deleted document {doc_id} from knowledge_brain.")
            return True
        except Exception as e:
            logger.error(f"Failed to delete document {doc_id}: {e}")
            return False

    def get_brain_stats(self) -> Dict[str, Any]:
        """Return knowledge brain statistics."""
        try:
            brain_count = self.client.count(self.brain_collection).count
            incidents_count = self.client.count(self.incidents_collection).count
            docs = self.list_documents()
            return {
                "total_chunks": brain_count,
                "total_documents": len(docs),
                "incident_vectors": incidents_count,
                "collections_active": 2,
            }
        except Exception as e:
            logger.error(f"Error getting brain stats: {e}")
            return {"total_chunks": 0, "total_documents": 0, "incident_vectors": 0, "collections_active": 0}

    # ─── Utilities ────────────────────────────────────────────────────────────

    def _chunk_text(self, text: str, chunk_size: int = 800, overlap: int = 100) -> List[str]:
        """Split text into overlapping chunks."""
        if len(text) <= chunk_size:
            return [text]

        chunks = []
        start = 0
        while start < len(text):
            end = min(start + chunk_size, len(text))
            # Try to break at a newline or space
            if end < len(text):
                for sep in ["\n\n", "\n", ". ", " "]:
                    pos = text.rfind(sep, start, end)
                    if pos > start + overlap:
                        end = pos + len(sep)
                        break
            chunks.append(text[start:end].strip())
            start = end - overlap
            if start >= len(text):
                break

        return [c for c in chunks if c.strip()]


vector_db = VectorDB()
