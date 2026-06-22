'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronLeft, Check, X, RotateCw, ShieldAlert, BookOpen,
  FileText, AlertTriangle, Terminal, CheckCircle2, Clock,
  Activity, Copy, Loader2, ArrowRight, GitBranch, Zap, TrendingUp, Brain
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchIncidentDetail, approveIncident, Incident, formatRelativeTime } from '../../../utils/api';
import NavBar from '../../../components/NavBar';

/* ── Pipeline nodes ── */
const PIPELINE_NODES = [
  { id: 'monitor_node',    label: 'Alert Received',   name: 'Detect',   desc: 'Alert parsed & classified', color: '#EF4444' },
  { id: 'research_node',   label: 'AI Researching',   name: 'Research', desc: 'Dual-brain RAG search',     color: '#3B82F6' },
  { id: 'enrichment_node', label: 'Enriching Context','name': 'Enrich', desc: 'GitHub & external context', color: '#06B6D4' },
  { id: 'synthesis_node',  label: 'Diagnosis Ready',  name: 'Diagnose', desc: 'AI generates fix plan',     color: '#8B5CF6' },
  { id: 'approval_node',   label: 'Your Approval',    name: 'Approve',  desc: 'You decide',                color: '#F59E0B' },
  { id: 'action_node',     label: 'Fix Applied',      name: 'Fix',      desc: 'Remediation executed',      color: '#22C55E' },
];

type NodeStatus = 'done' | 'active' | 'warn' | 'rejected' | 'waiting';

function getNodeStatus(nodeId: string, incident: Incident): NodeStatus {
  const order  = PIPELINE_NODES.map(n => n.id);
  const currIdx = order.indexOf(incident.current_node);
  const targIdx = order.indexOf(nodeId);

  if (incident.status === 'completed' && nodeId === 'action_node') return 'done';
  if (incident.status === 'rejected'  && nodeId === 'action_node') return 'rejected';
  if (nodeId === incident.current_node) {
    if (incident.status === 'pending_approval') return 'warn';
    return 'active';
  }
  if (incident.status === 'completed') return 'done';
  if (targIdx < currIdx) return 'done';
  return 'waiting';
}

function Pipeline({ incident }: { incident: Incident }) {
  return (
    <div className="card p-6">
      <p
        className="text-xs font-bold uppercase tracking-widest mb-5 flex items-center gap-2"
        style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}
      >
        <GitBranch className="w-3.5 h-3.5" />
        AI Pipeline Progress
      </p>

      {/* Desktop: horizontal */}
      <div className="hidden md:flex items-start gap-0">
        {PIPELINE_NODES.map((node, idx) => {
          const status = getNodeStatus(node.id, incident);
          const isDone = status === 'done';
          const isActive = status === 'active' || status === 'warn';
          const c = status === 'done' ? '#22C55E'
                  : status === 'warn' ? '#F59E0B'
                  : status === 'active' ? node.color
                  : status === 'rejected' ? '#EF4444'
                  : 'var(--text-3)';

          return (
            <div key={node.id} className="flex items-start flex-1">
              <div className="flex flex-col items-center w-full">
                {/* Circle */}
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center mb-2 relative z-10"
                  style={{
                    background: isDone ? 'rgba(34,197,94,0.15)' : isActive ? `${c}20` : 'var(--surface-2)',
                    border: `2px solid ${isDone ? '#22C55E' : isActive ? c : 'var(--border)'}`,
                    boxShadow: isActive ? `0 0 16px ${c}40` : 'none',
                    transition: 'all 0.3s ease',
                  }}
                >
                  {isDone ? (
                    <Check className="w-4 h-4" style={{ color: '#22C55E' }} />
                  ) : status === 'rejected' ? (
                    <X className="w-4 h-4" style={{ color: '#EF4444' }} />
                  ) : isActive ? (
                    <Loader2 className="w-4 h-4 animate-spin-icon" style={{ color: c }} />
                  ) : (
                    <span className="text-xs font-bold" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                      {idx + 1}
                    </span>
                  )}
                  {isActive && (
                    <span
                      className="absolute inset-0 rounded-full"
                      style={{ border: `2px solid ${c}`, animation: 'ping 1.5s ease-out infinite', opacity: 0.3 }}
                    />
                  )}
                </div>

                {/* Label */}
                <p className="text-xs font-semibold text-center" style={{ color: isDone || isActive ? 'var(--text)' : 'var(--text-3)' }}>
                  {node.name}
                </p>
                <p className="text-[10px] text-center mt-0.5" style={{ color: 'var(--text-3)' }}>{node.desc}</p>
              </div>

              {/* Connector */}
              {idx < PIPELINE_NODES.length - 1 && (
                <div
                  className="flex-shrink-0 mt-5 mx-1"
                  style={{
                    height: 2, width: '100%', minWidth: 16,
                    background: isDone
                      ? 'linear-gradient(90deg, #22C55E60, #22C55E20)'
                      : 'var(--border)',
                    transition: 'background 0.3s',
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile: vertical */}
      <div className="md:hidden flex flex-col gap-3">
        {PIPELINE_NODES.map((node, idx) => {
          const status = getNodeStatus(node.id, incident);
          const isDone = status === 'done';
          const isActive = status === 'active' || status === 'warn';
          const c = isDone ? '#22C55E' : status === 'warn' ? '#F59E0B' : isActive ? node.color : 'var(--text-3)';

          return (
            <div key={node.id} className="flex items-center gap-3">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                style={{
                  background: isDone ? 'rgba(34,197,94,0.12)' : isActive ? `${c}15` : 'var(--surface-2)',
                  border: `1.5px solid ${isDone ? '#22C55E' : isActive ? c : 'var(--border)'}`,
                }}
              >
                {isDone ? <Check className="w-3.5 h-3.5" style={{ color: '#22C55E' }} />
                        : isActive ? <Loader2 className="w-3.5 h-3.5 animate-spin-icon" style={{ color: c }} />
                        : <span className="text-[10px] font-bold" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>{idx + 1}</span>}
              </div>
              <div>
                <p className="text-sm font-semibold" style={{ color: isActive || isDone ? 'var(--text)' : 'var(--text-3)' }}>{node.name}</p>
                <p className="text-xs" style={{ color: 'var(--text-3)' }}>{node.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Status summary */}
      <div
        className="mt-5 pt-4 flex items-center justify-between text-xs"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <span style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
          Current step: {incident.current_node.replace('_', ' ')}
        </span>
        {incident.updated_at && (
          <span style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
            Updated {formatRelativeTime(incident.updated_at)}
          </span>
        )}
      </div>
    </div>
  );
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="btn btn-ghost btn-sm flex items-center gap-1.5"
      style={{ color: copied ? '#86EFAC' : 'var(--text-3)', fontSize: 11 }}
    >
      <Copy className="w-3.5 h-3.5" />
      {copied ? 'Copied!' : 'Copy'}
    </button>
  );
}

function RCABlock({ text }: { text: string }) {
  // Simple markdown-lite renderer
  return (
    <div className="text-sm leading-relaxed space-y-2" style={{ color: 'var(--text-2)' }}>
      {text.split('\n').map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        if (line.startsWith('### ')) return (
          <p key={i} className="font-bold text-sm mt-4" style={{ fontFamily: 'var(--font-display)', color: '#818CF8' }}>
            {line.replace('### ', '')}
          </p>
        );
        if (line.startsWith('## ')) return (
          <p key={i} className="font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>
            {line.replace('## ', '')}
          </p>
        );
        if (line.match(/^[-*] |^\d+\. /)) return (
          <div key={i} className="flex gap-2.5 pl-1">
            <span style={{ color: '#3B82F6', flexShrink: 0 }}>▸</span>
            <span>{line.replace(/^[-*\d.] /, '').replace(/\*\*(.*?)\*\*/g, '$1')}</span>
          </div>
        );
        // Bold inline
        const parts = line.split(/\*\*(.*?)\*\*/g);
        return (
          <p key={i}>
            {parts.map((p, j) =>
              j % 2 === 1
                ? <strong key={j} style={{ color: 'var(--text)', fontWeight: 600 }}>{p}</strong>
                : p.split(/`(.*?)`/g).map((q, k) =>
                    k % 2 === 1
                      ? <code key={k} className="px-1.5 py-0.5 rounded text-xs" style={{ background: 'rgba(99,102,241,0.12)', color: '#A5B4FC', fontFamily: 'var(--font-mono)' }}>{q}</code>
                      : q
                  )
            )}
          </p>
        );
      })}
    </div>
  );
}

interface EnrichmentData {
  github: string[];
  jira: string[];
  slack: string[];
  telemetry: string[];
}

function parseEnrichment(text: string): EnrichmentData {
  const data: EnrichmentData = { github: [], jira: [], slack: [], telemetry: [] };
  if (!text) return data;

  const lines = text.split('\n');
  let currentSec: keyof EnrichmentData | null = null;

  for (const line of lines) {
    const clean = line.trim();
    if (!clean) continue;

    // Check for section transitions
    if (clean.toLowerCase().includes('github issues')) {
      currentSec = 'github';
      continue;
    } else if (clean.toLowerCase().includes('jira tickets')) {
      currentSec = 'jira';
      continue;
    } else if (clean.toLowerCase().includes('slack discussion')) {
      currentSec = 'slack';
      continue;
    } else if (clean.toLowerCase().includes('telemetry snapshots') || clean.toLowerCase().includes('metrics)')) {
      currentSec = 'telemetry';
      continue;
    }

    if (currentSec && clean.startsWith('- ')) {
      data[currentSec].push(clean.substring(2));
    }
  }

  return data;
}

function TelemetryPanel({ contextText }: { contextText: string }) {
  const data = parseEnrichment(contextText);
  const hasData = data.github.length > 0 || data.jira.length > 0 || data.slack.length > 0 || data.telemetry.length > 0;

  if (!hasData) return null;

  return (
    <div className="card">
      <div className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4" style={{ color: '#F59E0B' }} />
          <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            DataBrain Telemetry & System Context
          </h2>
        </div>
        <span className="badge badge-amber" style={{ fontSize: 10 }}>Enriched</span>
      </div>
      <div className="p-6 space-y-6">
        
        {/* Telemetry metrics grid */}
        {data.telemetry.length > 0 && (
          <div className="space-y-3">
            <p className="text-[10px] font-bold uppercase tracking-wider font-mono" style={{ color: 'var(--text-3)' }}>
              ⚡ Telemetry snapshots
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {data.telemetry.map((item, idx) => {
                const match = item.match(/\*\*(.*?)\*\*:\s*`(.*?)`/);
                if (match) {
                  const [, name, val] = match;
                  const isWarning = val.toLowerCase().includes('warning') || val.toLowerCase().includes('critical') || parseFloat(val) > 85;
                  const isNormal = val.toLowerCase().includes('normal') || val.toLowerCase().includes('pass') || (parseFloat(val) > 0 && parseFloat(val) < 60);
                  
                  return (
                    <div 
                      key={idx} 
                      className="p-3.5 rounded-xl border flex flex-col justify-between"
                      style={{ 
                        background: 'rgba(255,255,255,0.02)', 
                        borderColor: isWarning ? 'rgba(245,158,11,0.25)' : 'var(--border)'
                      }}
                    >
                      <span className="text-[10px] uppercase font-bold truncate mb-1.5" style={{ color: 'var(--text-2)' }}>{name}</span>
                      <code 
                        className="text-base font-bold font-mono"
                        style={{ 
                          color: isWarning ? '#F59E0B' : isNormal ? '#22C55E' : 'var(--text)' 
                        }}
                      >
                        {val}
                      </code>
                    </div>
                  );
                }
                return (
                  <div key={idx} className="p-3 rounded-xl text-xs" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                    {item}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* GitHub issues */}
        {data.github.length > 0 && (
          <div className="space-y-3">
            <p className="text-[10px] font-bold uppercase tracking-wider font-mono" style={{ color: 'var(--text-3)' }}>
              🐙 Associated GitHub Issues
            </p>
            <div className="flex flex-col gap-2.5">
              {data.github.map((item, idx) => {
                const match = item.match(/\[(.*?)\]\((.*?)\)\s*\[#(.*?)\]\s*\[(.*?)\]/);
                if (match) {
                  const [, title, url, num, state] = match;
                  const isOpen = state.toLowerCase() === 'open';
                  return (
                    <a 
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3 rounded-xl border transition-colors hover:bg-[rgba(255,255,255,0.02)]"
                      style={{ borderColor: 'var(--border)', background: 'rgba(139,92,246,0.03)' }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded font-mono" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--text-2)' }}>
                          #{num}
                        </span>
                        <span className="text-xs font-medium truncate" style={{ color: 'var(--text)' }}>
                          {title}
                        </span>
                      </div>
                      <span 
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${isOpen ? 'badge-red' : 'badge-zinc'}`}
                      >
                        {state}
                      </span>
                    </a>
                  );
                }
                return (
                  <div key={idx} className="text-xs p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)' }}>
                    {item}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Jira Tickets */}
        {data.jira.length > 0 && (
          <div className="space-y-3">
            <p className="text-[10px] font-bold uppercase tracking-wider font-mono" style={{ color: 'var(--text-3)' }}>
              🎫 Related Jira Tickets
            </p>
            <div className="flex flex-col gap-2.5">
              {data.jira.map((item, idx) => {
                const match = item.match(/\[(.*?):\s*(.*?)\]\((.*?)\)\s*\|\s*Status:\s*\*(.*?)\*\s*\|\s*Assignee:\s*\*(.*?)\*/);
                if (match) {
                  const [, key, summary, url, status, assignee] = match;
                  return (
                    <a 
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl border transition-colors hover:bg-[rgba(255,255,255,0.02)]"
                      style={{ borderColor: 'var(--border)', background: 'rgba(59,130,246,0.03)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-bold font-mono tracking-wider text-blue-400">
                            {key}
                          </span>
                          <span className="text-xs font-bold truncate" style={{ color: 'var(--text)' }}>
                            {summary}
                          </span>
                        </div>
                        <p className="text-[10px]" style={{ color: 'var(--text-3)' }}>
                          Assignee: <span className="font-semibold" style={{ color: 'var(--text-2)' }}>{assignee}</span>
                        </p>
                      </div>
                      <span className="badge badge-zinc text-[10px] uppercase font-bold self-start sm:self-center">
                        {status}
                      </span>
                    </a>
                  );
                }
                return (
                  <div key={idx} className="text-xs p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border)' }}>
                    {item}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Slack messages */}
        {data.slack.length > 0 && (
          <div className="space-y-3">
            <p className="text-[10px] font-bold uppercase tracking-wider font-mono" style={{ color: 'var(--text-3)' }}>
              💬 Recent Slack Discussion
            </p>
            <div className="flex flex-col gap-2.5">
              {data.slack.map((item, idx) => {
                const match = item.match(/\*\*(.*?)\*\*\s*\((.*?)\):\s*"(.*?)"/);
                const matchLink = item.match(/\[\*\*(.*?)\*\*\s*in\s*#(.*?)\]\((.*?)\):\s*"(.*?)"/);
                
                let user = "User";
                let detail = "";
                let msg = item;
                let url = "";

                if (matchLink) {
                  [, user, detail, url, msg] = matchLink;
                  detail = `#${detail}`;
                } else if (match) {
                  [, user, detail, msg] = match;
                }

                const cardContent = (
                  <div className="flex items-start gap-3">
                    <div 
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black text-white" 
                      style={{ background: 'linear-gradient(135deg, #10B981, #059669)', fontFamily: 'var(--font-mono)' }}
                    >
                      {user.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>{user}</span>
                        <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded font-mono" style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-3)' }}>
                          {detail}
                        </span>
                      </div>
                      <p className="text-xs italic leading-relaxed" style={{ color: 'var(--text-2)' }}>
                        "{msg}"
                      </p>
                    </div>
                  </div>
                );

                if (url) {
                  return (
                    <a 
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-3.5 rounded-xl border transition-colors hover:bg-[rgba(255,255,255,0.02)]"
                      style={{ borderColor: 'var(--border)', background: 'rgba(34,197,94,0.03)' }}
                    >
                      {cardContent}
                    </a>
                  );
                }

                return (
                  <div 
                    key={idx} 
                    className="p-3.5 rounded-xl border"
                    style={{ borderColor: 'var(--border)', background: 'rgba(34,197,94,0.03)' }}
                  >
                    {cardContent}
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

export default function IncidentDetailPage() {
  const { id } = useParams() as { id: string };
  const [incident, setIncident] = useState<Incident | null>(null);
  const [loading, setLoading] = useState(true);
  const [deciding, setDeciding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRejectionForm, setShowRejectionForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [operatorId, setOperatorId] = useState('operator-1');

  const load = useCallback(async () => {
    try {
      setIncident(await fetchIncidentDetail(id));
      setError(null);
    } catch {
      setError('Could not load this incident. The backend may have restarted.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [load]);

  const decide = async (approved: boolean, reason?: string, opId?: string) => {
    setDeciding(true);
    try {
      setIncident(await approveIncident(id, approved, opId || operatorId, reason));
      setShowRejectionForm(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setDeciding(false);
    }
  };

  /* ── Loading ── */
  if (loading) return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <NavBar />
      <div className="flex items-center justify-center pt-40">
        <div className="flex flex-col items-center gap-4">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)' }}
          >
            <RotateCw className="w-7 h-7 animate-spin-icon" style={{ color: '#3B82F6' }} />
          </div>
          <p style={{ color: 'var(--text-2)' }}>Loading incident…</p>
        </div>
      </div>
    </div>
  );

  /* ── Not found ── */
  if (!incident) return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>
      <NavBar />
      <div className="flex items-center justify-center pt-40">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm px-6">
          <ShieldAlert className="w-12 h-12" style={{ color: '#EF4444' }} />
          <div>
            <p className="text-lg font-bold mb-2" style={{ fontFamily: 'var(--font-display)' }}>Incident not found</p>
            <p className="text-sm" style={{ color: 'var(--text-2)' }}>
              {error || 'This incident no longer exists. The backend may have restarted and lost in-memory state.'}
            </p>
          </div>
          <Link href="/dashboard" className="btn btn-primary btn-sm">← Back to Dashboard</Link>
        </div>
      </div>
    </div>
  );

  const isResolved = ['completed', 'rejected'].includes(incident.status);
  const isPending  = incident.status === 'pending_approval';

  /* ── Severity colours ── */
  const sevColor = incident.severity === 'CRITICAL' ? '#EF4444' : '#F59E0B';

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', color: 'var(--text)', fontFamily: 'var(--font-body)' }}>
      <NavBar />

      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* ── Breadcrumb / header ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="btn btn-ghost btn-sm">
              <ChevronLeft className="w-4 h-4" /> Dashboard
            </Link>
            <span style={{ color: 'var(--text-3)' }}>/</span>
            <span className="text-sm" style={{ color: 'var(--text-2)', fontFamily: 'var(--font-mono)' }}>
              #{id.substring(0, 8)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="badge"
              style={{
                background: `${sevColor}15`,
                color: sevColor,
                borderColor: `${sevColor}30`,
              }}
            >
              {incident.severity}
            </span>
            <span
              className="badge badge-zinc"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
            >
              {incident.service}
            </span>
            {incident.workflow_id === 'cost-optimization' && (
              <span
                className="badge"
                style={{ background: 'rgba(34,197,94,0.12)', color: '#86EFAC', borderColor: 'rgba(34,197,94,0.3)', fontSize: 11 }}
              >
                💰 Cost Optimization
              </span>
            )}
          </div>
        </div>

        {/* ── Alert summary banner ── */}
        <div
          className="rounded-2xl p-5 mb-6"
          style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }}
        >
          <div className="flex items-start gap-4">
            <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: '#EF4444' }} />
            <div>
              <p className="font-semibold mb-1" style={{ color: 'var(--text)' }}>{incident.alert_title}</p>
              <p className="text-sm" style={{ color: 'var(--text-2)' }}>{incident.alert_description}</p>
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div
            className="p-4 rounded-xl mb-6 flex items-center gap-3 text-sm"
            style={{ background: 'var(--red-dim)', border: '1px solid rgba(239,68,68,0.25)', color: '#FCA5A5' }}
          >
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {/* ── Pipeline ── */}
        <div className="mb-6">
          <Pipeline incident={incident} />
        </div>

        {/* ── APPROVAL GATE — most prominent ── */}
        <AnimatePresence>
          {isPending && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="mb-6 rounded-2xl overflow-hidden"
              style={{ border: '2px solid rgba(245,158,11,0.4)', boxShadow: '0 0 40px rgba(245,158,11,0.1)' }}
            >
              {/* Amber header */}
              <div
                className="px-6 py-4 flex items-center gap-3"
                style={{ background: 'rgba(245,158,11,0.12)', borderBottom: '1px solid rgba(245,158,11,0.2)' }}
              >
                <Clock className="w-5 h-5" style={{ color: '#F59E0B' }} />
                <div>
                  <p className="font-bold" style={{ color: '#FDE68A', fontFamily: 'var(--font-display)' }}>
                    Waiting for your approval
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                    The AI has a fix ready. Review it below and decide whether to apply it.
                  </p>
                </div>
              </div>

              <div className="p-6" style={{ background: 'rgba(245,158,11,0.04)' }}>
                {/* Proposed fix */}
                {incident.suggested_action && (
                  <div className="mb-6">
                    <div className="flex items-center justify-between mb-2">
                      <p
                        className="text-xs font-bold uppercase tracking-widest"
                        style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}
                      >
                        Proposed fix
                      </p>
                      <CopyBtn text={incident.suggested_action} />
                    </div>
                    <div className="terminal max-h-48 overflow-y-auto">
                      <code className="whitespace-pre-wrap t-cyan">{incident.suggested_action}</code>
                    </div>
                  </div>
                )}

                {/* Learning loop — relevant rejected fixes the agent hard-avoided */}
                {(() => {
                  const all = incident.suppressed_actions ?? [];
                  const binding = all.filter((s) => s.binding !== false);
                  const advisory = all.filter((s) => s.binding === false);
                  return (
                    <>
                      {binding.length > 0 && (
                        <div
                          className="mb-6 rounded-xl p-4"
                          style={{ background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.35)' }}
                        >
                          <div className="flex items-center gap-2 mb-2">
                            <Brain className="w-4 h-4" style={{ color: '#C084FC' }} />
                            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: '#C084FC', fontFamily: 'var(--font-mono)' }}>
                              Learning loop active
                            </p>
                          </div>
                          <p className="text-sm mb-3" style={{ color: 'var(--text-2)' }}>
                            Orion avoided {binding.length} previously-rejected
                            {binding.length === 1 ? ' fix' : ' fixes'} and proposed a different remediation.
                          </p>
                          <div className="flex flex-col gap-2">
                            {binding.map((s, i) => (
                              <div key={i} className="rounded-lg p-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                                <div className="flex items-start gap-2">
                                  <X className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color: '#FCA5A5' }} />
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium line-through" style={{ color: 'var(--text-2)' }}>
                                      {s.rejected_action}
                                    </p>
                                    {s.concepts && s.concepts.length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                                        <span className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                                          Avoided
                                        </span>
                                        {s.concepts.map((c, ci) => (
                                          <span
                                            key={ci}
                                            className="text-[11px] font-medium px-2 py-0.5 rounded-full capitalize"
                                            style={{ background: 'rgba(168,85,247,0.14)', color: '#C084FC', border: '1px solid rgba(168,85,247,0.3)' }}
                                          >
                                            {c}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    <p className="text-xs mt-2" style={{ color: 'var(--text-3)' }}>
                                      Rejected before{s.service ? ` on ${s.service}` : ''}: “{s.rejection_reason}”
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {advisory.length > 0 && (
                        <div
                          className="mb-6 rounded-xl p-4"
                          style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.3)' }}
                        >
                          <div className="flex items-center gap-2 mb-2">
                            <AlertTriangle className="w-4 h-4" style={{ color: '#F59E0B' }} />
                            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: '#FDE68A', fontFamily: 'var(--font-mono)' }}>
                              Heads-up — rejected in another context
                            </p>
                          </div>
                          <p className="text-sm mb-3" style={{ color: 'var(--text-2)' }}>
                            Similar {advisory.length === 1 ? 'fix was' : 'fixes were'} rejected before, but on a different
                            service — shown for context, not blocked. Use your judgment.
                          </p>
                          <div className="flex flex-col gap-2">
                            {advisory.map((s, i) => (
                              <div key={i} className="rounded-lg p-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                                <p className="text-sm" style={{ color: 'var(--text-2)' }}>{s.rejected_action}</p>
                                <p className="text-xs mt-1.5" style={{ color: 'var(--text-3)' }}>
                                  Rejected before{s.service ? ` on ${s.service}` : ''}: “{s.rejection_reason}”
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Decision buttons */}
                {!showRejectionForm ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fade-in">
                    <button
                      disabled={deciding}
                      onClick={() => decide(true)}
                      className="btn btn-approve py-4 text-base"
                    >
                      {deciding ? <><Loader2 className="w-4 h-4 animate-spin-icon" /> Processing…</> : <><Check className="w-5 h-5" /> Yes, apply this fix</>}
                    </button>
                    <button
                      disabled={deciding}
                      onClick={() => setShowRejectionForm(true)}
                      className="btn btn-reject py-4 text-base"
                    >
                      <X className="w-5 h-5" /> No, skip this fix
                    </button>
                  </div>
                ) : (
                  <div className="card-2 p-5 border border-red-500/25 bg-red-950/10 rounded-xl flex flex-col gap-4 animate-fade-up">
                    <div>
                      <h4 className="text-sm font-bold text-red-400 mb-1" style={{ fontFamily: 'var(--font-display)' }}>
                        Operator Rejection Feedback
                      </h4>
                      <p className="text-xs" style={{ color: 'var(--text-2)' }}>
                        Your feedback will be stored in SQLite and vectorized into the Qdrant negative learning loop. The agent will avoid proposing this specific remediation logic for similar future incidents.
                      </p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                        Operator ID
                      </label>
                      <input
                        type="text"
                        value={operatorId}
                        onChange={(e) => setOperatorId(e.target.value)}
                        className="px-3 py-2 rounded-lg text-sm focus:outline-none"
                        style={{
                          background: 'var(--surface-2)',
                          border: '1px solid var(--border-2)',
                          color: 'var(--text)',
                        }}
                        placeholder="operator-1"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                        Reason for Rejection
                      </label>
                      <textarea
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        className="px-3 py-2 rounded-lg text-sm focus:outline-none min-h-[80px]"
                        style={{
                          background: 'var(--surface-2)',
                          border: '1px solid var(--border-2)',
                          color: 'var(--text)',
                        }}
                        placeholder="e.g., Downstream database is not the bottleneck; cache layer is overloaded."
                        rows={3}
                        required
                      />
                    </div>

                    <div className="flex justify-end gap-2 mt-2">
                      <button
                        onClick={() => setShowRejectionForm(false)}
                        className="btn btn-secondary py-2 px-4 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => decide(false, rejectionReason, operatorId)}
                        disabled={deciding || !rejectionReason.trim()}
                        className="btn py-2 px-4 text-xs font-bold"
                        style={{
                          background: 'var(--red)',
                          color: '#fff',
                          opacity: deciding || !rejectionReason.trim() ? 0.5 : 1,
                        }}
                      >
                        {deciding && <Loader2 className="w-3.5 h-3.5 animate-spin-icon" />}
                        Confirm Rejection & Skip
                      </button>
                    </div>
                  </div>
                )}
                
                {!showRejectionForm && (
                  <p className="text-xs text-center mt-3" style={{ color: 'var(--text-3)' }}>
                    If you reject, the incident stays open and no changes are made.
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Two column body ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ── Main content (2/3) ── */}
          <div className="lg:col-span-2 flex flex-col gap-5">

            {/* RAG Matches */}
            <div className="card">
              <div
                className="px-6 py-4 flex items-center justify-between"
                style={{ borderBottom: '1px solid var(--border)' }}
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4" style={{ color: '#06B6D4' }} />
                  <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                    Similar past incidents found
                  </h2>
                </div>
                {incident.similar_incidents?.length > 0 && (
                  <span className="badge badge-blue">{incident.similar_incidents.length} matches</span>
                )}
              </div>
              <div className="p-6">
                {incident.similar_incidents?.length > 0 ? (
                  <div className="flex flex-col gap-4">
                    {incident.similar_incidents.map((past, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl p-4"
                        style={{ background: 'rgba(6,182,212,0.05)', border: '1px solid rgba(6,182,212,0.15)' }}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{past.title}</p>
                          <span
                            className="badge"
                            style={{ background: 'rgba(6,182,212,0.1)', color: '#67E8F9', borderColor: 'rgba(6,182,212,0.2)', fontSize: 10 }}
                          >
                            Match #{idx + 1}
                          </span>
                        </div>
                        <p className="text-xs mb-3 leading-relaxed" style={{ color: 'var(--text-2)' }}>{past.description}</p>
                        <div
                          className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3"
                          style={{ borderTop: '1px solid rgba(6,182,212,0.1)' }}
                        >
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>Root cause was</p>
                            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>{past.rca}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest mb-1.5" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>Fix that worked</p>
                            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>{past.remediation_plan}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className="text-center py-8 rounded-xl border border-dashed text-sm"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-3)' }}
                  >
                    {incident.status === 'triggered'
                      ? 'Research agent is currently searching…'
                      : 'No similar past incidents found in the knowledge base.'}
                  </div>
                )}
              </div>
            </div>

            {/* Telemetry & System Context Card */}
            <TelemetryPanel contextText={incident.github_context} />

            {/* AI Diagnosis (RCA) */}
            <div className="card">
              <div
                className="px-6 py-4 flex items-center justify-between"
                style={{ borderBottom: '1px solid var(--border)' }}
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4" style={{ color: '#8B5CF6' }} />
                  <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                    AI Diagnosis (Root Cause Analysis)
                  </h2>
                </div>
                {incident.rca && <CopyBtn text={incident.rca} />}
              </div>
              <div className="p-6">
                {incident.rca ? (
                  <div
                    className="rounded-xl p-5"
                    style={{ background: 'rgba(139,92,246,0.05)', border: '1px solid rgba(139,92,246,0.15)' }}
                  >
                    <RCABlock text={incident.rca} />
                  </div>
                ) : (
                  <div
                    className="text-center py-10 rounded-xl border border-dashed"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <Loader2 className="w-6 h-6 animate-spin-icon mx-auto mb-2" style={{ color: 'var(--text-3)' }} />
                    <p className="text-sm" style={{ color: 'var(--text-3)' }}>
                      Waiting for AI to generate diagnosis…
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Remediation output */}
            {isResolved && (
              <div className="card">
                <div
                  className="px-6 py-4 flex items-center justify-between"
                  style={{ borderBottom: '1px solid var(--border)' }}
                >
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5">
                      <span className="w-3 h-3 rounded-full" style={{ background: '#FF5F57' }} />
                      <span className="w-3 h-3 rounded-full" style={{ background: '#FFBD2E' }} />
                      <span className="w-3 h-3 rounded-full" style={{ background: '#28C840' }} />
                    </div>
                    <Terminal className="w-4 h-4 ml-1" style={{ color: '#52525B' }} />
                    <span className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                      Execution Log
                    </span>
                  </div>
                  <span
                    className="badge"
                    style={{
                      background: incident.status === 'completed' ? 'var(--green-dim)' : 'rgba(255,255,255,0.05)',
                      color: incident.status === 'completed' ? '#86EFAC' : 'var(--text-2)',
                      borderColor: incident.status === 'completed' ? 'rgba(34,197,94,0.3)' : 'var(--border)',
                    }}
                  >
                    Exit {incident.status === 'completed' ? '0 — OK' : '1 — Skipped'}
                  </span>
                </div>
                <div className="p-5">
                  <div className="terminal min-h-[120px] max-h-64 overflow-y-auto whitespace-pre-wrap">
                    {incident.remediation_log || 'No log output.'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── Sidebar (1/3) ── */}
          <div className="flex flex-col gap-5">

            {/* Status card */}
            <div className="card p-5">
              <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                Incident Status
              </p>
              {incident.status === 'completed' ? (
                <div className="text-center py-4">
                  <CheckCircle2 className="w-10 h-10 mx-auto mb-2" style={{ color: '#22C55E' }} />
                  <p className="font-bold mb-0.5" style={{ fontFamily: 'var(--font-display)', color: '#86EFAC' }}>Fixed!</p>
                  <p className="text-xs" style={{ color: 'var(--text-2)' }}>AI successfully applied the fix and verified service health.</p>
                </div>
              ) : incident.status === 'rejected' ? (
                <div className="text-center py-4">
                  <X className="w-10 h-10 mx-auto mb-2 p-2 rounded-full" style={{ color: '#FCA5A5', background: 'var(--red-dim)' }} />
                  <p className="font-bold mb-0.5" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>Skipped</p>
                  <p className="text-xs" style={{ color: 'var(--text-2)' }}>You chose not to apply the fix. The service may still need manual attention.</p>
                </div>
              ) : isPending ? (
                <div className="text-center py-4">
                  <Clock className="w-10 h-10 mx-auto mb-2" style={{ color: '#F59E0B', animation: 'pulse-slow 2s ease-in-out infinite' }} />
                  <p className="font-bold mb-0.5" style={{ fontFamily: 'var(--font-display)', color: '#FDE68A' }}>Needs your OK</p>
                  <p className="text-xs" style={{ color: 'var(--text-2)' }}>Review the proposed fix above and approve or reject it.</p>
                </div>
              ) : (
                <div className="text-center py-4">
                  <Loader2 className="w-10 h-10 mx-auto mb-2 animate-spin-icon" style={{ color: '#3B82F6' }} />
                  <p className="font-bold mb-0.5" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>AI working…</p>
                  <p className="text-xs" style={{ color: 'var(--text-2)' }}>The AI agents are actively investigating this incident.</p>
                </div>
              )}
            </div>

            {/* AI Assessment */}
            {(incident.confidence_score > 0 || incident.risk_level !== 'unknown') && (
              <div className="card p-5">
                <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                  AI Assessment
                </p>
                <div className="flex flex-col gap-4">
                  {/* Confidence Score */}
                  {incident.confidence_score > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs" style={{ color: 'var(--text-2)' }}>Diagnosis confidence</span>
                        <span
                          className="text-xs font-bold"
                          style={{
                            color: incident.confidence_score >= 80 ? '#22C55E'
                                 : incident.confidence_score >= 50 ? '#F59E0B' : '#EF4444'
                          }}
                        >
                          {incident.confidence_score}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full" style={{ background: 'var(--surface-2)' }}>
                        <div
                          className="h-1.5 rounded-full"
                          style={{
                            width: `${incident.confidence_score}%`,
                            background: incident.confidence_score >= 80 ? 'linear-gradient(90deg, #16A34A, #22C55E)'
                                      : incident.confidence_score >= 50 ? 'linear-gradient(90deg, #D97706, #F59E0B)'
                                      : 'linear-gradient(90deg, #DC2626, #EF4444)',
                            transition: 'width 0.8s ease',
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Risk Level */}
                  {incident.risk_level && incident.risk_level !== 'unknown' && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs" style={{ color: 'var(--text-2)' }}>Risk level</span>
                      <span
                        className="text-xs font-bold px-2.5 py-1 rounded-full capitalize"
                        style={{
                          background: {
                            critical: 'rgba(239,68,68,0.12)', high: 'rgba(245,158,11,0.12)',
                            medium: 'rgba(59,130,246,0.12)', low: 'rgba(34,197,94,0.12)',
                          }[incident.risk_level] ?? 'rgba(255,255,255,0.05)',
                          color: {
                            critical: '#FCA5A5', high: '#FDE68A', medium: '#93C5FD', low: '#86EFAC',
                          }[incident.risk_level] ?? 'var(--text-2)',
                        }}
                      >
                        {incident.risk_level}
                      </span>
                    </div>
                  )}

                  {/* ETA */}
                  {incident.estimated_fix_time && incident.estimated_fix_time !== 'unknown' && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs" style={{ color: 'var(--text-2)' }}>Estimated fix time</span>
                      <span className="text-xs font-medium" style={{ color: '#F59E0B', fontFamily: 'var(--font-mono)' }}>
                        {incident.estimated_fix_time}
                      </span>
                    </div>
                  )}

                  {/* Projected savings (cost-optimization workflow) */}
                  {incident.estimated_savings && (
                    <div
                      className="flex items-center justify-between rounded-lg px-3 py-2.5 mt-1"
                      style={{ background: 'rgba(34,197,94,0.10)', border: '1px solid rgba(34,197,94,0.3)' }}
                    >
                      <span className="text-xs font-medium" style={{ color: '#86EFAC' }}>💰 Projected savings</span>
                      <span className="text-sm font-bold" style={{ color: '#22C55E', fontFamily: 'var(--font-display)' }}>
                        {incident.estimated_savings}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Metadata */}
            <div className="card p-5">
              <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                Details
              </p>
              <div className="flex flex-col gap-2.5 text-sm">
                {[
                  { label: 'Incident ID', value: `#${id.substring(0, 8)}`, mono: true },
                  { label: 'Service', value: incident.service, mono: true },
                  { label: 'Severity', value: incident.severity, color: sevColor },
                  { label: 'Created', value: incident.created_at ? formatRelativeTime(incident.created_at) : '—', mono: true },
                  { label: 'Last update', value: incident.updated_at ? formatRelativeTime(incident.updated_at) : '—', mono: true },
                ].map(({ label, value, color, mono }) => (
                  <div key={label} className="flex justify-between items-center gap-2">
                    <span style={{ color: 'var(--text-2)' }}>{label}</span>
                    <span
                      className="text-right truncate"
                      style={{
                        color: color || 'var(--text)',
                        fontFamily: mono ? 'var(--font-mono)' : 'inherit',
                        fontSize: mono ? 11 : 14,
                      }}
                    >
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Timeline */}
            {incident.timeline?.length > 0 && (
              <div className="card p-5">
                <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                  Activity Timeline
                </p>
                <div className="relative flex flex-col gap-0">
                  <div
                    className="absolute left-[10px] top-2 bottom-2 w-px"
                    style={{ background: 'var(--border)' }}
                  />
                  {incident.timeline.map((entry, idx) => {
                    const isLast = idx === incident.timeline.length - 1;
                    return (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.06 }}
                        className="flex gap-4 pb-4 last:pb-0 relative"
                      >
                        <div
                          className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 relative z-10 mt-0.5"
                          style={{
                            background: isLast ? 'rgba(59,130,246,0.2)' : 'var(--surface-2)',
                            border: `1.5px solid ${isLast ? '#3B82F6' : 'var(--border)'}`,
                          }}
                        >
                          {isLast ? (
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ background: '#3B82F6', animation: 'pulse-slow 2s ease-in-out infinite' }}
                            />
                          ) : (
                            <Check className="w-2.5 h-2.5" style={{ color: '#22C55E' }} />
                          )}
                        </div>
                        <div className="flex-1 min-w-0 pt-0.5">
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>
                            {entry.message}
                          </p>
                          <p
                            className="text-[10px] mt-1"
                            style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}
                          >
                            {formatRelativeTime(entry.timestamp)}
                          </p>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* If not pending, show proposed fix in sidebar */}
            {!isPending && incident.suggested_action && (
              <div className="card">
                <div
                  className="px-5 py-4 flex items-center justify-between"
                  style={{ borderBottom: '1px solid var(--border)' }}
                >
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4" style={{ color: '#8B5CF6' }} />
                    <span className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>Fix Plan</span>
                  </div>
                  <CopyBtn text={incident.suggested_action} />
                </div>
                <div className="p-4">
                  <div className="terminal max-h-40 overflow-y-auto whitespace-pre-wrap t-cyan" style={{ fontSize: 11 }}>
                    {incident.suggested_action}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
