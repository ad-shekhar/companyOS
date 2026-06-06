import logging
import uuid
from typing import List, Dict, Any
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams
from src.config import settings

logger = logging.getLogger(__name__)

# Mock Embedder if GEMINI_API_KEY is missing, to keep the server running
class DummyEmbedder:
    def __init__(self, dimension: int = 768):
        self.dimension = dimension

    def embed_query(self, text: str) -> List[float]:
        # Stable deterministic hashing for simple vector generation
        import hashlib
        h = hashlib.sha256(text.encode('utf-8')).digest()
        vec = []
        for i in range(self.dimension):
            # Generate pseudo-random float between -1 and 1 based on hash
            idx = (i * 7) % len(h)
            val = (h[idx] / 128.0) - 1.0
            vec.append(val)
        # Normalize vector
        norm = sum(x*x for x in vec) ** 0.5
        return [x / (norm or 1.0) for x in vec]

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        return [self.embed_query(t) for t in texts]

class VectorDB:
    def __init__(self):
        self.collection_name = "past_incidents"
        self.client = None
        self.embeddings = None
        self.dimension = 768 # Standard Gemini embedding-001 size
        
        # Initialize Embeddings
        if settings.GEMINI_API_KEY:
            try:
                from langchain_google_genai import GoogleGenAIEmbeddings
                self.embeddings = GoogleGenAIEmbeddings(
                    model="models/embedding-001",
                    google_api_key=settings.GEMINI_API_KEY
                )
                logger.info("Initialized Google Gemini Embeddings.")
            except Exception as e:
                logger.error(f"Failed to initialize Gemini Embeddings: {e}. Falling back to DummyEmbedder.")
                self.embeddings = DummyEmbedder(self.dimension)
        else:
            logger.warning("GEMINI_API_KEY not found in configuration. Using local DummyEmbedder (TF-IDF approximation).")
            self.embeddings = DummyEmbedder(self.dimension)
            
        # Initialize Qdrant client
        self._init_qdrant()
        
    def _init_qdrant(self):
        # Try to connect to remote/docker Qdrant if enabled
        if not settings.USE_LOCAL_QDRANT:
            try:
                self.client = QdrantClient(
                    url=settings.QDRANT_URL,
                    api_key=settings.QDRANT_API_KEY,
                    timeout=5
                )
                # Test connection
                self.client.get_collections()
                logger.info(f"Connected to remote Qdrant at {settings.QDRANT_URL}")
                return
            except Exception as e:
                logger.warning(f"Could not connect to Qdrant at {settings.QDRANT_URL}: {e}. Falling back to local disk storage.")
        
        # Fallback to local storage (SQLite based Qdrant)
        try:
            import os
            os.makedirs("./qdrant_db", exist_ok=True)
            self.client = QdrantClient(path="./qdrant_db")
            logger.info("Initialized local disk-based Qdrant database at ./qdrant_db")
        except Exception as e:
            logger.error(f"Failed to initialize local Qdrant db: {e}. Falling back to in-memory Qdrant.")
            self.client = QdrantClient(location=":memory:")

    def setup_and_seed(self):
        # Create collection if it doesn't exist
        collections = self.client.get_collections().collections
        exists = any(c.name == self.collection_name for c in collections)
        
        if not exists:
            logger.info(f"Creating collection {self.collection_name}...")
            self.client.create_collection(
                collection_name=self.collection_name,
                vectors_config=VectorParams(size=self.dimension, distance=Distance.COSINE)
            )
            self._seed_data()
        else:
            logger.info(f"Collection {self.collection_name} already exists. Skipping seed.")

    def _seed_data(self):
        logger.info("Seeding past incidents database...")
        mock_incidents = [
            {
                "title": "Database connection pool exhausted on service: user-profile-service",
                "description": "CRITICAL: Database connection pool exhausted on service: user-profile-service. High rate of 500 internal server errors on user profile GET endpoints.",
                "rca": "A connection leak was identified in `/v1/users/profile` endpoint where session context manager did not yield connection back to the pool because of a missing finally block inside a nested asynchronous call.",
                "remediation_plan": "1. Restart `user-profile-service` pods to clear active leaks.\n2. Apply hot-fix to wrap session handler in try-finally.",
                "service": "user-profile-service",
                "severity": "CRITICAL"
            },
            {
                "title": "Redis memory usage exceeded 95% on cache-redis-0",
                "description": "WARNING: Redis memory usage exceeded 95% on cache-redis-0. Cache evicted warnings and latency spike on token validation.",
                "rca": "Session tokens generated by auth-service did not have an expiration TTL set. They accumulated indefinitely in redis db 0 causing memory exhaustion.",
                "remediation_plan": "1. Execute Redis command to apply 3600s TTL to all matching session tokens.\n2. Deploy auth-service hot-fix `SESSION_TTL=3600` config.",
                "service": "auth-service",
                "severity": "HIGH"
            },
            {
                "title": "Pod billing-service OOMKilled",
                "description": "CRITICAL: Pod billing-service-5c8f8d9b-x2k9s OOMKilled. Container terminated with exit code 137 (Out of Memory).",
                "rca": "Memory limits in Kubernetes deployment manifest was set too low (256MB) while the JVM heap size defaults to a higher ratio, causing container memory ceiling breach during invoice calculation runs.",
                "remediation_plan": "1. Increase memory limit to 1GB and request CPU to 0.5 in Helm values.\n2. Set `-XX:MaxRAMPercentage=75.0` JVM flag to prevent heap from breaching limits.",
                "service": "billing-service",
                "severity": "CRITICAL"
            },
            {
                "title": "SSL Handshake Failed for gateway.companyos.internal",
                "description": "CRITICAL: SSL Handshake Failed for gateway.companyos.internal - Certificate Expired. Direct connection gateway rejected by clients.",
                "rca": "DNS validation failed during the automated cert-manager Let's Encrypt cron run because the Cloudflare API token had expired, preventing creation of TXT records for DNS-01 challenge.",
                "remediation_plan": "1. Update the Cloudflare API token Secret in namespace kube-system.\n2. Trigger cert-manager validation rebuild: `kubectl rollout restart deployment cert-manager`.",
                "service": "api-gateway",
                "severity": "CRITICAL"
            },
            {
                "title": "Stripe payment API response latency > 5000ms",
                "description": "HIGH: Stripe payment Gateway response latency > 5000ms. Checkout completions dropping. Outbound HTTP client times out.",
                "rca": "Stripe API experienced a partial regional service degradation in Stripe's US-East endpoint. Outbound connections hung in read state without socket timeout limits.",
                "remediation_plan": "1. Temporarily activate circuit breaker on checkout-service to reject non-essential charge validations.\n2. Set outbound connection read timeout to 3000ms in payment client configuration.",
                "service": "checkout-service",
                "severity": "HIGH"
            }
        ]
        
        points = []
        for incident in mock_incidents:
            text_to_embed = f"Title: {incident['title']}\nDescription: {incident['description']}"
            vector = self.embeddings.embed_query(text_to_embed)
            
            points.append(
                PointStruct(
                    id=str(uuid.uuid4()),
                    vector=vector,
                    payload=incident
                )
            )
            
        self.client.upsert(
            collection_name=self.collection_name,
            points=points
        )
        logger.info(f"Successfully seeded {len(mock_incidents)} past incidents.")

    def search_similar_incidents(self, alert_description: str, limit: int = 2) -> List[Dict[str, Any]]:
        try:
            vector = self.embeddings.embed_query(alert_description)
            results = self.client.search(
                collection_name=self.collection_name,
                query_vector=vector,
                limit=limit
            )
            return [hit.payload for hit in results]
        except Exception as e:
            logger.error(f"Error searching vector DB: {e}")
            return []

vector_db = VectorDB()
