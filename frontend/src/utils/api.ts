// ─── Types ────────────────────────────────────────────────────────────────────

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

export interface BrainStats {
  total_chunks: number;
  total_documents: number;
  incident_vectors: number;
  collections_active: number;
}

export interface SystemStatus {
  timestamp: string;
  gemini_api: 'configured' | 'missing_key';
  vector_db: string;
  total_incidents: number;
  active_incidents: number;
  resolved_incidents: number;
  brain_stats: BrainStats;
  integrations: {
    slack: boolean;
    github: boolean;
    pagerduty: boolean;
  };
  agents: AgentInfo[];
}

export interface Incident {
  id: string;
  alert_title: string;
  alert_description: string;
  service: string;
  severity: string;
  similar_incidents: SimilarIncident[];
  github_context: string;
  rca: string;
  suggested_action: string;
  confidence_score: number;
  risk_level: string;
  estimated_fix_time: string;
  estimated_savings?: string;
  workflow_id?: string;
  suppressed_actions?: SuppressedAction[];
  status: 'triggered' | 'researched' | 'synthesized' | 'pending_approval' | 'approved' | 'rejected' | 'completed';
  approved: boolean | null;
  remediation_log: string | null;
  current_node: string;
  created_at: string;
  updated_at: string;
  timeline: TimelineEntry[];
}

/** A previously-rejected fix the learning loop steered the agent away from. */
export interface SuppressedAction {
  rejected_action: string;
  rejection_reason: string;
  service: string;
  score: number;
  /** Remediation approaches detected in the rejected fix (e.g. "circuit breaker"). */
  concepts?: string[];
  /** True = relevant to this incident and hard-suppressed; false = advisory caution only. */
  binding?: boolean;
}

export interface SimilarIncident {
  title: string;
  description?: string;
  content?: string;
  rca?: string;
  remediation_plan?: string;
  service?: string;
  severity?: string;
  _source_collection?: string;
  _score?: number;
}

export interface TriggerPayload {
  alert_title: string;
  alert_description: string;
  service: string;
  severity: string;
  /** Which workflow runs this event. Defaults to "incident-response" on the backend. */
  workflow_id?: string;
}

export interface BrainDocument {
  doc_id: string;
  title: string;
  source_type: string;
  source_url: string;
  total_chunks: number;
  preview: string;
}

export interface IntegrationStatus {
  slack: { configured: boolean; type: string; description: string };
  github: { configured: boolean; org: string; description: string };
  pagerduty: { configured: boolean; description: string };
  jira: { configured: boolean; description: string };
  prometheus: { configured: boolean; description: string };
  datadog: { configured: boolean; description: string };
}

export interface AnalyticsData {
  summary: {
    total_incidents: number;
    completed: number;
    rejected: number;
    active: number;
    pending_approval: number;
    resolution_rate: number;
    approval_rate: number;
    mttr_seconds: number | null;
    mttr_display: string;
    mttd_seconds: number | null;
    mttd_display: string;
    human_baseline_display: string;
    speedup_factor: number | null;
  };
  severity_breakdown: Record<string, number>;
  top_services: Array<{ service: string; total: number; resolved: number; severity_critical: number }>;
  recent_incidents: Array<{ id: string; service: string; severity: string; status: string; created_at: string }>;
  agent_performance: Record<string, { name: string; [key: string]: string | number | boolean | null | undefined }>;
}

// ─── Base URL ─────────────────────────────────────────────────────────────────

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001';

// ─── Core Incident API ────────────────────────────────────────────────────────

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
    throw new Error((errorData as { detail?: string }).detail || 'Failed to trigger incident');
  }
  return res.json();
}

export async function approveIncident(
  id: string,
  approved: boolean,
  operatorId?: string,
  rejectionReason?: string
): Promise<Incident> {
  const res = await fetch(`${BASE_URL}/api/v1/incidents/${id}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      approved,
      operator_id: operatorId || 'operator-1',
      rejection_reason: rejectionReason
    }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error((errorData as { detail?: string }).detail || 'Failed to approve incident');
  }
  return res.json();
}

// ─── Knowledge Brain API ──────────────────────────────────────────────────────

export async function fetchBrainDocuments(): Promise<{ documents: BrainDocument[]; stats: BrainStats }> {
  const res = await fetch(`${BASE_URL}/api/v1/brain/documents`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch brain documents');
  return res.json();
}

export async function ingestBrainText(payload: {
  title: string;
  content: string;
  source_type?: string;
  source_url?: string;
}): Promise<{ status: string; message: string; doc_id: string; chunks: number }> {
  const res = await fetch(`${BASE_URL}/api/v1/brain/ingest/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to ingest text');
  return data;
}

export async function ingestBrainUrl(payload: {
  url: string;
  title?: string;
}): Promise<{ status: string; message: string; doc_id: string; chunks: number }> {
  const res = await fetch(`${BASE_URL}/api/v1/brain/ingest/url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to ingest URL');
  return data;
}

export async function ingestBrainFile(
  file: File
): Promise<{ status: string; message: string; doc_id: string; chunks: number }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${BASE_URL}/api/v1/brain/ingest/file`, {
    method: 'POST',
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to ingest file');
  return data;
}

export async function deleteBrainDocument(docId: string): Promise<void> {
  const res = await fetch(`${BASE_URL}/api/v1/brain/documents/${docId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete document');
}

// ─── Analytics API ────────────────────────────────────────────────────────────

export async function fetchAnalytics(): Promise<AnalyticsData> {
  const res = await fetch(`${BASE_URL}/api/v1/analytics`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch analytics');
  return res.json();
}

// ─── Integrations API ─────────────────────────────────────────────────────────

export async function fetchIntegrationStatus(): Promise<IntegrationStatus> {
  const res = await fetch(`${BASE_URL}/api/v1/integrations/status`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch integration status');
  return res.json();
}

export async function testSlackIntegration(message?: string): Promise<{ status: string; message: string }> {
  const res = await fetch(`${BASE_URL}/api/v1/integrations/slack/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: message || '👋 Orion integration test!' }),
  });
  return res.json();
}

export async function testJiraIntegration(): Promise<{ status: string; message: string }> {
  const res = await fetch(`${BASE_URL}/api/v1/integrations/jira/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return res.json();
}

export async function testPrometheusIntegration(): Promise<{ status: string; message: string }> {
  const res = await fetch(`${BASE_URL}/api/v1/integrations/prometheus/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return res.json();
}

export async function testDatadogIntegration(): Promise<{ status: string; message: string }> {
  const res = await fetch(`${BASE_URL}/api/v1/integrations/datadog/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return res.json();
}

// ─── Utilities ────────────────────────────────────────────────────────────────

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

export function getSourceTypeIcon(sourceType: string): string {
  const icons: Record<string, string> = {
    url: '🌐',
    pdf: '📄',
    markdown: '📝',
    text: '📋',
    manual: '✍️',
    runbook: '📖',
    seeded_incident: '🔴',
    file: '📁',
  };
  return icons[sourceType] ?? '📄';
}
