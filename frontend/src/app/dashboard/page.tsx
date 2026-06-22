'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ShieldAlert, CheckCircle2, Clock, Cpu, ArrowRight, RefreshCw,
  Zap, Play, AlertTriangle, Eye, XCircle, RotateCw, Activity,
  Plus, ChevronRight, Terminal
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import NavBar from '../../components/NavBar';
import {
  fetchIncidents, fetchSystemStatus, triggerIncident,
  Incident, TriggerPayload, SystemStatus, formatRelativeTime,
} from '../../utils/api';

/* ── Mock alert templates ── */
const ALERTS: (TriggerPayload & { about: string })[] = [
  {
    alert_title: 'CRITICAL: Database connection pool exhausted',
    alert_description: 'High rate of 500 errors on user profile endpoints. Max pool size (100) exceeded.',
    service: 'user-profile-service',
    severity: 'CRITICAL',
    about: 'DB is out of connections — users getting errors',
  },
  {
    alert_title: 'WARNING: Redis memory usage exceeded 95%',
    alert_description: 'Cache eviction warnings and latency spikes on session token validation.',
    service: 'auth-service',
    severity: 'HIGH',
    about: 'Cache is almost full — logins may fail',
  },
  {
    alert_title: 'CRITICAL: Pod billing-service OOMKilled',
    alert_description: 'Container terminated with exit code 137 (Out of Memory) during invoice run.',
    service: 'billing-service',
    severity: 'CRITICAL',
    about: 'Billing crashed mid-run — invoices not sent',
  },
  {
    alert_title: 'CRITICAL: SSL Certificate expired for api-gateway',
    alert_description: 'Certificate expired. TLS handshake failing for all client connections.',
    service: 'api-gateway',
    severity: 'CRITICAL',
    about: 'HTTPS is broken — API completely down',
  },
  {
    alert_title: 'HIGH: Stripe payment API latency > 5000ms',
    alert_description: 'Checkout completions dropping. Outbound HTTP client timing out on Stripe endpoint.',
    service: 'checkout-service',
    severity: 'HIGH',
    about: 'Payments are slow — customers abandoning checkout',
  },
  {
    workflow_id: 'cost-optimization',
    alert_title: 'Cost: orphaned cloud resources detected',
    alert_description: '12 unattached EBS volumes (3.2TB) idle for 30+ days, plus an idle ElastiCache node — accruing spend with no active workload.',
    service: 'aws-account-prod',
    severity: 'MEDIUM',
    about: 'Wasted cloud spend — safe to clean up and save $',
  },
];

/* ── Status badge ── */
function StatusBadge({ status }: { status: Incident['status'] }) {
  const cfg: Record<Incident['status'], { label: string; cls: string; dotColor: string }> = {
    triggered:        { label: 'AI Analyzing',    cls: 'badge-red',    dotColor: '#EF4444' },
    researched:       { label: 'Researching',     cls: 'badge-blue',   dotColor: '#3B82F6' },
    synthesized:      { label: 'Synthesizing',    cls: 'badge-blue',   dotColor: '#3B82F6' },
    pending_approval: { label: 'Needs Approval',  cls: 'badge-amber',  dotColor: '#F59E0B' },
    approved:         { label: 'Fixing…',         cls: 'badge-blue',   dotColor: '#3B82F6' },
    completed:        { label: 'Fixed ✓',         cls: 'badge-green',  dotColor: '#22C55E' },
    rejected:         { label: 'Skipped',         cls: 'badge-zinc',   dotColor: '#52525B' },
  };
  const c = cfg[status] ?? { label: status, cls: 'badge-zinc', dotColor: '#52525B' };
  const isActive = !['completed', 'rejected'].includes(status);
  return (
    <span className={`badge ${c.cls}`}>
      <span
        className="dot"
        style={{
          background: c.dotColor,
          boxShadow: isActive ? `0 0 6px ${c.dotColor}` : 'none',
          animation: isActive ? 'pulse-slow 2s ease-in-out infinite' : 'none',
          width: 6, height: 6
        }}
      />
      {c.label}
    </span>
  );
}

/* ── Severity badge ── */
function SeverityPill({ severity }: { severity: string }) {
  if (severity === 'CRITICAL')
    return <span className="badge badge-red" style={{ fontSize: 10 }}>CRITICAL</span>;
  return <span className="badge badge-amber" style={{ fontSize: 10 }}>HIGH</span>;
}

/* ── KPI Card ── */
function KpiCard({
  label, value, sub, icon: Icon, color, pulse,
}: {
  label: string; value: string | number; sub: string;
  icon: any; color: string; pulse?: boolean;
}) {
  return (
    <div
      className="card p-6 flex flex-col justify-between"
      style={{ minHeight: 120, position: 'relative', overflow: 'hidden' }}
    >
      {/* Background glow */}
      <div
        style={{
          position: 'absolute', top: -40, right: -40,
          width: 120, height: 120, borderRadius: '50%',
          background: `radial-gradient(circle, ${color}15 0%, transparent 70%)`,
          pointerEvents: 'none',
        }}
      />
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium" style={{ color: 'var(--text-2)' }}>{label}</span>
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ background: `${color}18`, border: `1px solid ${color}25` }}
        >
          <Icon className="w-4 h-4" style={{ color }} />
        </div>
      </div>
      <div>
        <p
          className="text-3xl font-bold leading-none mb-1"
          style={{ fontFamily: 'var(--font-display)', color: pulse ? color : 'var(--text)' }}
        >
          {value}
        </p>
        <p className="text-xs" style={{ color: 'var(--text-3)' }}>{sub}</p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | 'active' | 'resolved'>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [showSimulator, setShowSimulator] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [inc, sys] = await Promise.all([fetchIncidents(), fetchSystemStatus()]);
      setIncidents(inc.slice().reverse());
      setStatus(sys);
      setError(null);
    } catch {
      setError('Cannot connect to Orion backend. Make sure it\'s running on port 8001.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    const t = setInterval(loadAll, 4000);
    return () => clearInterval(t);
  }, [loadAll]);

  const handleTrigger = async (template: TriggerPayload & { about: string }) => {
    setTriggering(template.service);
    try {
      const inc = await triggerIncident(template);
      showToast(`AI agents deployed for ${template.service}`);
      await loadAll();
      window.location.href = `/incidents/${inc.id}`;
    } catch (e: any) {
      setError(e.message || 'Failed to trigger incident.');
    } finally {
      setTriggering(null);
    }
  };

  const filtered = incidents.filter(i => {
    if (tab === 'active')   return !['completed', 'rejected'].includes(i.status);
    if (tab === 'resolved') return ['completed', 'rejected'].includes(i.status);
    return true;
  });

  const activeCount   = incidents.filter(i => !['completed', 'rejected'].includes(i.status)).length;
  const resolvedCount = incidents.filter(i => i.status === 'completed').length;
  const pendingCount  = incidents.filter(i => i.status === 'pending_approval').length;
  const total         = incidents.length;

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', color: 'var(--text)', fontFamily: 'var(--font-body)' }}>
      <NavBar />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: -50, x: '-50%' }}
            className="fixed top-20 left-1/2 z-50 px-5 py-3 rounded-xl text-sm font-medium flex items-center gap-2"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border-2)', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}
          >
            <Zap className="w-4 h-4" style={{ color: '#3B82F6' }} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto px-6 py-10">

        {/* ── Page header ── */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-10">
          <div>
            <h1
              className="text-3xl font-bold mb-1"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.01em' }}
            >
              Incident Dashboard
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-2)' }}>
              Real-time view of all AI-managed incidents. Auto-refreshes every 4 seconds.
            </p>
          </div>
          <button
            onClick={() => setShowSimulator(v => !v)}
            className="btn btn-primary gap-2"
          >
            <Plus className="w-4 h-4" />
            Simulate an Incident
          </button>
        </div>

        {/* ── Error banner ── */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="mb-6 p-4 rounded-xl flex items-center gap-3 text-sm"
              style={{ background: 'var(--red-dim)', border: '1px solid rgba(239,68,68,0.25)', color: '#FCA5A5' }}
            >
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <span className="flex-1">{error}</span>
              <button onClick={loadAll} className="btn btn-sm btn-ghost" style={{ color: '#FCA5A5' }}>
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Gemini warning ── */}
        {status?.gemini_api === 'missing_key' && (
          <div
            className="mb-6 p-4 rounded-xl flex items-start gap-3 text-sm"
            style={{ background: 'var(--amber-dim)', border: '1px solid rgba(245,158,11,0.25)' }}
          >
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: '#F59E0B' }} />
            <div>
              <p className="font-semibold mb-0.5" style={{ color: '#FDE68A' }}>
                AI is using basic mode (no Gemini key)
              </p>
              <p style={{ color: 'var(--text-2)' }}>
                Add <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'rgba(255,255,255,0.07)', fontFamily: 'var(--font-mono)', color: '#FDE68A' }}>GEMINI_API_KEY=your-key</code> to{' '}
                <code className="text-xs" style={{ fontFamily: 'var(--font-mono)', color: '#FDE68A' }}>backend/.env</code> and restart the server to enable full AI-powered diagnosis.
              </p>
            </div>
          </div>
        )}

        {/* ── KPI cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <KpiCard label="Total Incidents" value={total} sub="in this session" icon={Activity} color="#3B82F6" />
          <KpiCard
            label="Active Now"
            value={activeCount}
            sub={activeCount === 0 ? 'all clear' : 'being handled by AI'}
            icon={ShieldAlert}
            color={activeCount > 0 ? '#EF4444' : '#22C55E'}
            pulse={activeCount > 0}
          />
          <KpiCard
            label="Need Your OK"
            value={pendingCount}
            sub={pendingCount === 0 ? 'no approvals needed' : 'waiting for your review'}
            icon={Clock}
            color={pendingCount > 0 ? '#F59E0B' : '#52525B'}
            pulse={pendingCount > 0}
          />
          <KpiCard
            label="Fixed by AI"
            value={resolvedCount}
            sub={total > 0 ? `${Math.round((resolvedCount / total) * 100)}% resolution rate` : 'no incidents yet'}
            icon={CheckCircle2}
            color="#22C55E"
          />
        </div>

        {/* ── Simulator panel (expandable) ── */}
        <AnimatePresence>
          {showSimulator && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              style={{ overflow: 'hidden' }}
              className="mb-8"
            >
              <div className="card p-6">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Play className="w-5 h-5" style={{ color: '#3B82F6' }} />
                    <h2 className="text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                      Incident Simulator
                    </h2>
                  </div>
                  <button
                    onClick={() => setShowSimulator(false)}
                    className="btn btn-ghost btn-sm"
                  >
                    <XCircle className="w-4 h-4" /> Close
                  </button>
                </div>
                <p className="text-sm mb-6" style={{ color: 'var(--text-2)' }}>
                  Pick an incident to simulate. AI agents will immediately start diagnosing it, and you'll be taken to the live command console.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {ALERTS.map((template, idx) => (
                    <button
                      key={idx}
                      disabled={triggering !== null}
                      onClick={() => handleTrigger(template)}
                      className="text-left p-4 rounded-xl transition-all"
                      style={{
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        cursor: triggering !== null ? 'not-allowed' : 'pointer',
                        opacity: triggering !== null && triggering !== template.service ? 0.5 : 1,
                      }}
                      onMouseEnter={e => {
                        if (triggering !== null) return;
                        (e.currentTarget as HTMLElement).style.borderColor = template.severity === 'CRITICAL' ? 'rgba(239,68,68,0.4)' : 'rgba(245,158,11,0.4)';
                        (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
                      }}
                      onMouseLeave={e => {
                        (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)';
                        (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
                      }}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <span
                          className="text-xs font-bold font-mono tracking-wider"
                          style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}
                        >
                          {template.service}
                        </span>
                        <SeverityPill severity={template.severity} />
                      </div>
                      <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text)' }}>
                        {template.about}
                      </p>
                      <p className="text-xs mb-3" style={{ color: 'var(--text-2)', lineHeight: 1.5 }}>
                        {template.alert_description}
                      </p>
                      <div
                        className="flex items-center gap-1.5 text-xs font-semibold"
                        style={{ color: triggering === template.service ? '#93C5FD' : '#3B82F6' }}
                      >
                        {triggering === template.service ? (
                          <><RotateCw className="w-3.5 h-3.5 animate-spin-icon" /> Deploying agents…</>
                        ) : (
                          <><Zap className="w-3.5 h-3.5" /> Deploy AI agents <ArrowRight className="w-3 h-3" /></>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Main content grid ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* ── Incident list (2/3) ── */}
          <div className="lg:col-span-2">
            <div className="card overflow-hidden">
              {/* Table header */}
              <div
                className="px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between"
                style={{ borderBottom: '1px solid var(--border)' }}
              >
                <div>
                  <h2 className="text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                    All Incidents
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                    {total} total · {activeCount} active · {resolvedCount} resolved
                  </p>
                </div>

                {/* Tabs */}
                <div
                  className="flex rounded-lg p-1 gap-1"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                >
                  {(['all', 'active', 'resolved'] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-all"
                      style={{
                        background: tab === t ? '#3B82F6' : 'transparent',
                        color: tab === t ? '#fff' : 'var(--text-2)',
                        boxShadow: tab === t ? '0 0 12px rgba(59,130,246,0.35)' : 'none',
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Table body */}
              {loading ? (
                <div className="flex flex-col items-center justify-center gap-3 py-24">
                  <RotateCw className="w-6 h-6 animate-spin-icon" style={{ color: '#3B82F6' }} />
                  <p className="text-sm" style={{ color: 'var(--text-2)' }}>Loading incidents…</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-4 py-24 text-center px-8">
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                  >
                    <ShieldAlert className="w-8 h-8" style={{ color: 'var(--text-3)' }} />
                  </div>
                  <div>
                    <p className="font-semibold mb-1" style={{ fontFamily: 'var(--font-display)' }}>
                      {tab === 'all' ? 'No incidents yet' : `No ${tab} incidents`}
                    </p>
                    <p className="text-sm" style={{ color: 'var(--text-2)' }}>
                      {tab === 'all'
                        ? 'Click "Simulate an Incident" above to fire a test alert and watch AI respond.'
                        : `Switch to "All" to see everything.`}
                    </p>
                  </div>
                  {tab === 'all' && (
                    <button onClick={() => setShowSimulator(true)} className="btn btn-primary btn-sm gap-1.5">
                      <Plus className="w-3.5 h-3.5" /> Simulate now
                    </button>
                  )}
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>What happened</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                      {filtered.map(inc => (
                        <motion.tr
                          key={inc.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                        >
                          <td style={{ width: 160 }}>
                            <div>
                              <p
                                className="text-xs font-bold mb-0.5 font-mono tracking-wider uppercase"
                                style={{ color: '#818CF8', fontFamily: 'var(--font-mono)' }}
                              >
                                {inc.service}
                              </p>
                              <SeverityPill severity={inc.severity} />
                              {inc.created_at && (
                                <p className="text-[10px] mt-1" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                                  {formatRelativeTime(inc.created_at)}
                                </p>
                              )}
                            </div>
                          </td>
                          <td>
                            <p className="text-sm font-medium line-clamp-1" style={{ color: 'var(--text)' }}>
                              {inc.alert_title.replace(/^(CRITICAL|WARNING|HIGH): /, '')}
                            </p>
                            <p className="text-xs line-clamp-1 mt-0.5" style={{ color: 'var(--text-2)' }}>
                              {inc.alert_description}
                            </p>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <StatusBadge status={inc.status} />
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <Link
                              href={`/incidents/${inc.id}`}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
                              style={{
                                color: inc.status === 'pending_approval' ? '#F59E0B' : '#3B82F6',
                              }}
                            >
                              {inc.status === 'pending_approval' ? (
                                <><Clock className="w-3.5 h-3.5" /> Approve now</>
                              ) : (
                                <><Eye className="w-3.5 h-3.5" /> View details</>
                              )}
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* ── Sidebar (1/3) ── */}
          <div className="flex flex-col gap-5">

            {/* Agent status */}
            <div className="card p-5">
              <h3
                className="text-sm font-bold mb-4 flex items-center gap-2"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <Cpu className="w-4 h-4" style={{ color: '#3B82F6' }} />
                Your AI Team
              </h3>
              <div className="flex flex-col gap-3">
                {(status?.agents ?? [
                  { id: 'sv', name: 'Supervisor Agent',    state: 'idle' },
                  { id: 'rs', name: 'Research Agent',      state: 'connected' },
                  { id: 'ex', name: 'SRE Executor',        state: 'enforcing_gate_policy' },
                ]).map((agent, i) => {
                  const colors = ['#8B5CF6', '#06B6D4', '#22C55E'];
                  const initials = ['SV', 'RS', 'EX'];
                  const stateLabels: Record<string, { label: string; color: string }> = {
                    idle:                  { label: 'Idle · ready',       color: 'var(--text-3)' },
                    connected:             { label: 'Connected',           color: '#86EFAC' },
                    enforcing_gate_policy: { label: 'Gate enforced',       color: '#93C5FD' },
                    degraded:              { label: 'Degraded',            color: '#FDE68A' },
                  };
                  const stateInfo = stateLabels[agent.state] ?? { label: agent.state, color: 'var(--text-3)' };
                  const c = colors[i] ?? '#52525B';
                  return (
                    <div
                      key={agent.id}
                      className="flex items-center gap-3 p-3 rounded-xl"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    >
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-black flex-shrink-0"
                        style={{
                          background: `${c}18`, color: c,
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {initials[i]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>
                          {agent.name}
                        </p>
                        <p className="text-[10px] font-mono mt-0.5" style={{ color: stateInfo.color }}>
                          {stateInfo.label}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <Link
                href="/agents"
                className="mt-4 text-xs font-medium flex items-center gap-1 transition-colors"
                style={{ color: 'var(--text-2)' }}
                onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
                onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-2)')}
              >
                View detailed agent status <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* System status */}
            <div className="card p-5">
              <h3
                className="text-sm font-bold mb-4"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                System Health
              </h3>
              <div className="flex flex-col gap-3">
                {[
                  {
                    label: 'Backend API',
                    value: 'Online',
                    color: '#22C55E',
                    ok: true,
                  },
                  {
                    label: 'Gemini AI',
                    value: status?.gemini_api === 'configured' ? 'Active' : 'No key',
                    color: status?.gemini_api === 'configured' ? '#22C55E' : '#F59E0B',
                    ok: status?.gemini_api === 'configured',
                  },
                  {
                    label: 'Vector DB (Qdrant)',
                    value: status?.vector_db === 'healthy' ? 'Healthy' : 'Local mode',
                    color: status?.vector_db === 'healthy' ? '#22C55E' : '#06B6D4',
                    ok: true,
                  },
                ].map(({ label, value, color, ok }) => (
                  <div key={label} className="flex items-center justify-between text-sm">
                    <span style={{ color: 'var(--text-2)' }}>{label}</span>
                    <span className="flex items-center gap-1.5 font-medium" style={{ color }}>
                      <span className="dot" style={{ background: color, boxShadow: `0 0 5px ${color}`, width: 6, height: 6 }} />
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick tip */}
            <div
              className="p-5 rounded-2xl"
              style={{ background: 'var(--blue-dim)', border: '1px solid rgba(59,130,246,0.2)' }}
            >
              <p className="text-xs font-bold mb-2" style={{ color: '#93C5FD' }}>💡 Quick tip</p>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
                When an incident shows <strong style={{ color: '#FDE68A' }}>"Needs Approval"</strong>, click it to review the AI's proposed fix and decide whether to approve or reject it.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
