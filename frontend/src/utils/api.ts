export interface TimelineEntry {
  node: string;
  message: string;
  timestamp: string;
}

export interface AgentInfo {
  id: string;
  name: string;
  state: string;
}

export interface SystemStatus {
  timestamp: string;
  gemini_api: 'configured' | 'missing_key';
  vector_db: string;
  total_incidents: number;
  active_incidents: number;
  resolved_incidents: number;
  agents: AgentInfo[];
}

export interface Incident {
  id: string;
  alert_title: string;
  alert_description: string;
  service: string;
  severity: string;
  similar_incidents: SimilarIncident[];
  rca: string;
  suggested_action: string;
  status: 'triggered' | 'researched' | 'synthesized' | 'pending_approval' | 'approved' | 'rejected' | 'completed';
  approved: boolean | null;
  remediation_log: string | null;
  current_node: string;
  created_at: string;
  updated_at: string;
  timeline: TimelineEntry[];
}

export interface SimilarIncident {
  title: string;
  description: string;
  rca: string;
  remediation_plan: string;
  service: string;
  severity: string;
}

export interface TriggerPayload {
  alert_title: string;
  alert_description: string;
  service: string;
  severity: string;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001';

export async function fetchSystemStatus(): Promise<SystemStatus> {
  const res = await fetch(`${BASE_URL}/api/v1/system/status`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch system status');
  return res.json();
}

export async function fetchIncidents(): Promise<Incident[]> {
  const res = await fetch(`${BASE_URL}/api/v1/incidents`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch incidents');
  return res.json();
}

export async function fetchIncidentDetail(id: string): Promise<Incident> {
  const res = await fetch(`${BASE_URL}/api/v1/incidents/${id}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch incident details');
  return res.json();
}

export async function triggerIncident(payload: TriggerPayload): Promise<Incident> {
  const res = await fetch(`${BASE_URL}/api/v1/incidents/trigger`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to trigger incident');
  }
  return res.json();
}

export async function approveIncident(id: string, approved: boolean): Promise<Incident> {
  const res = await fetch(`${BASE_URL}/api/v1/incidents/${id}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approved }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to approve incident');
  }
  return res.json();
}

export function formatRelativeTime(isoString: string): string {
  if (!isoString) return 'just now';
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}
