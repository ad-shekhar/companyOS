import logging
import json
import sqlite3
from typing import Dict, Any, List

logger = logging.getLogger(__name__)

def seed_graph_db(db_path: str):
    """Seed the property graph tables in SQLite if they are empty (Synchronous)."""
    try:
        with sqlite3.connect(db_path) as db:
            cursor = db.cursor()
            cursor.execute("SELECT count(*) FROM graph_nodes")
            row = cursor.fetchone()
            if row and row[0] > 0:
                logger.info("Graph DB already seeded. Skipping graph seed.")
                return

            logger.info("Seeding property graph DB with default service topology...")
            
            # 1. Add nodes
            nodes = [
                ("service:user-profile-service", "SERVICE", "user-profile-service", json.dumps({"description": "User profile CRUD and profile photos service"})),
                ("service:auth-service", "SERVICE", "auth-service", json.dumps({"description": "Handles authentication, token issuing and session validations"})),
                ("service:billing-service", "SERVICE", "billing-service", json.dumps({"description": "Invoicing and payment processing gateway"})),
                ("service:api-gateway", "SERVICE", "api-gateway", json.dumps({"description": "Central entry point routing public traffic"})),
                ("service:checkout-service", "SERVICE", "checkout-service", json.dumps({"description": "Cart items checkout and order finalizations"})),
                
                ("db:profile-db", "DATABASE", "profile-db", json.dumps({"type": "PostgreSQL", "cluster": "aws-rds-east-01"})),
                ("db:auth-redis", "DATABASE", "auth-redis", json.dumps({"type": "Redis", "cluster": "cache-redis-0"})),
                ("db:billing-db", "DATABASE", "billing-db", json.dumps({"type": "PostgreSQL", "cluster": "aws-rds-east-02"})),
                
                ("team:platform-team", "TEAM", "platform-team", json.dumps({"lead": "Sarah Chen", "channel": "#ops-platform"})),
                ("team:billing-team", "TEAM", "billing-team", json.dumps({"lead": "Michael Brown", "channel": "#ops-billing"})),
                
                ("developer:alex-rivera", "DEVELOPER", "Alex Rivera", json.dumps({"email": "alex.r@companyos.internal", "github": "alexr-ops"})),
                ("developer:sarah-chen", "DEVELOPER", "Sarah Chen", json.dumps({"email": "sarah.c@companyos.internal", "github": "schen-dev"})),
                ("developer:michael-brown", "DEVELOPER", "Michael Brown", json.dumps({"email": "michael.b@companyos.internal", "github": "mbrown-dev"}))
            ]
            
            cursor.executemany(
                "INSERT INTO graph_nodes (node_id, node_type, node_name, properties) VALUES (?, ?, ?, ?)",
                nodes
            )
            
            # 2. Add edges
            edges = [
                ("service:user-profile-service", "db:profile-db", "DEPENDS_ON", json.dumps({"weight": 1.0})),
                ("service:auth-service", "db:auth-redis", "DEPENDS_ON", json.dumps({"weight": 1.0})),
                ("service:billing-service", "db:billing-db", "DEPENDS_ON", json.dumps({"weight": 1.0})),
                
                ("service:checkout-service", "service:user-profile-service", "DEPENDS_ON", json.dumps({"weight": 0.8})),
                ("service:checkout-service", "service:billing-service", "DEPENDS_ON", json.dumps({"weight": 0.9})),
                ("service:api-gateway", "service:checkout-service", "DEPENDS_ON", json.dumps({"weight": 0.7})),
                ("service:api-gateway", "service:auth-service", "DEPENDS_ON", json.dumps({"weight": 0.9})),
                
                ("service:user-profile-service", "team:platform-team", "OWNS", json.dumps({})),
                ("service:auth-service", "team:platform-team", "OWNS", json.dumps({})),
                ("service:api-gateway", "team:platform-team", "OWNS", json.dumps({})),
                ("service:checkout-service", "team:platform-team", "OWNS", json.dumps({})),
                ("service:billing-service", "team:billing-team", "OWNS", json.dumps({})),
                
                ("developer:alex-rivera", "team:platform-team", "MEMBER_OF", json.dumps({})),
                ("developer:sarah-chen", "team:platform-team", "MEMBER_OF", json.dumps({})),
                ("developer:michael-brown", "team:billing-team", "MEMBER_OF", json.dumps({}))
            ]
            
            cursor.executemany(
                "INSERT INTO graph_edges (source_id, target_id, relationship_type, properties) VALUES (?, ?, ?, ?)",
                edges
            )
            
            db.commit()
            logger.info("Successfully seeded graph nodes and edges.")
    except Exception as e:
        logger.error(f"Failed to seed graph database: {e}")

def get_incident_neighborhood(db_path: str, service_name: str) -> str:
    """Perform a 2-hop topological traversal query to retrieve system context for the synthesis agent (Synchronous)."""
    if not service_name or service_name == "unknown":
        return ""
        
    try:
        service_id = f"service:{service_name}"
        with sqlite3.connect(db_path) as db:
            cursor = db.cursor()
            
            # 1-hop dependencies / details
            query = """
            SELECT n.node_id, n.node_type, n.node_name, e.relationship_type, n.properties
            FROM graph_edges e
            JOIN graph_nodes n ON e.target_id = n.node_id
            WHERE e.source_id = ?
            UNION
            SELECT n.node_id, n.node_type, n.node_name, e.relationship_type, n.properties
            FROM graph_edges e
            JOIN graph_nodes n ON e.source_id = n.node_id
            WHERE e.target_id = ?
            """
            cursor.execute(query, (service_id, service_id))
            rows = cursor.fetchall()
                
            if not rows:
                return ""
                
            # Build summary of relations
            depends_on_list = []
            owned_by_list = []
            for r_id, r_type, r_name, rel, props_str in rows:
                props = json.loads(props_str or "{}")
                if rel == "DEPENDS_ON":
                    depends_on_list.append(f"{r_type.lower()} '{r_name}'")
                elif rel == "OWNS":
                    owned_by_list.append(f"team '{r_name}' (Lead: {props.get('lead', 'N/A')}, Channel: {props.get('channel', 'N/A')})")
                    
            summary = f"Topology context for '{service_name}':\n"
            if depends_on_list:
                summary += f"- Relational dependencies: Depends directly on {', '.join(depends_on_list)}.\n"
            if owned_by_list:
                summary += f"- Ownership: Maintained by {', '.join(owned_by_list)}.\n"
                
            # 2-hop traversal (e.g., developers in teams that own this service)
            team_ids = [r_id for r_id, r_type, _, rel, _ in rows if r_type == "TEAM" and rel == "OWNS"]
            if team_ids:
                devs_list = []
                for team_id in team_ids:
                    query_devs = """
                    SELECT n.node_name, n.properties
                    FROM graph_edges e
                    JOIN graph_nodes n ON e.source_id = n.node_id
                    WHERE e.target_id = ? AND e.relationship_type = 'MEMBER_OF'
                    """
                    cursor.execute(query_devs, (team_id,))
                    dev_rows = cursor.fetchall()
                    for dev_name, dev_props_str in dev_rows:
                        dev_props = json.loads(dev_props_str or "{}")
                        devs_list.append(f"{dev_name} ({dev_props.get('email', 'N/A')})")
                if devs_list:
                    summary += f"- Team Members: Developers linked to this team are {', '.join(devs_list)}.\n"
                    
            return summary
    except Exception as e:
        logger.error(f"Error querying incident neighborhood in graph: {e}")
        return ""
