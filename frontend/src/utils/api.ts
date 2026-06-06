export interface Incident {
  id: string;
  alert_title: string;
  alert_description: string;
  service: string;
  severity: string;
  similar_incidents: any[];
  rca: string;
  suggested_action: string;
  status: 'triggered' | 'researched' | 'synthesized' | 'pending_approval' | 'approved' | 'rejected' | 'completed';
  approved: boolean | null;
  remediation_log: string | null;
  current_node: string;
}

export interface TriggerPayload {
  alert_title: string;
  alert_description: string;
  service: string;
  severity: string;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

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
