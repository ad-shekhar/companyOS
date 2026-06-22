'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  BarChart2, TrendingUp, Clock, CheckCircle2, AlertTriangle, Activity,
  Zap, Brain, ShieldAlert, Cpu, RotateCw, Loader2
} from 'lucide-react';
import { motion } from 'framer-motion';
import NavBar from '../../components/NavBar';
import { fetchAnalytics, AnalyticsData, formatRelativeTime } from '../../utils/api';

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ icon: Icon, label, value, sub, color, pulse = false }: {
  icon: any; label: string; value: string | number; sub: string; color: string; pulse?: boolean;
}) {
  return (
    <div className="card p-6 flex flex-col gap-3" style={{ position: 'relative', overflow: 'hidden' }}>
      <div style={{
        position: 'absolute', top: -40, right: -40, width: 130, height: 130, borderRadius: '50%',
        background: `radial-gradient(circle, ${color}12 0%, transparent 70%)`, pointerEvents: 'none',
      }} />
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium" style={{ color: 'var(--text-2)' }}>{label}</span>
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${color}18`, border: `1px solid ${color}25` }}>
          <Icon className="w-4 h-4" style={{ color }} />
        </div>
      </div>
      <div>
        <p
          className="text-4xl font-bold leading-none mb-1"
          style={{ fontFamily: 'var(--font-display)', color: pulse ? color : 'var(--text)' }}
        >
          {value}
        </p>
        <p className="text-xs" style={{ color: 'var(--text-3)' }}>{sub}</p>
      </div>
    </div>
  );
}

// ─── Horizontal Bar ───────────────────────────────────────────────────────────
function HBar({ label, value, max, color, sub }: {
  label: string; value: number; max: number; color: string; sub?: string;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium truncate max-w-[160px]" style={{ color: 'var(--text)', fontFamily: 'var(--font-mono)' }}>{label}</span>
        <span className="font-bold" style={{ color }}>{value}</span>
      </div>
      <div className="h-2 rounded-full" style={{ background: 'var(--surface-2)' }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
          className="h-2 rounded-full"
          style={{ background: `linear-gradient(90deg, ${color}80, ${color})` }}
        />
      </div>
      {sub && <p className="text-[10px]" style={{ color: 'var(--text-3)' }}>{sub}</p>}
    </div>
  );
}

// ─── Severity Badge ───────────────────────────────────────────────────────────
function SevBadge({ severity }: { severity: string }) {
  const cfg: Record<string, { bg: string; color: string }> = {
    CRITICAL: { bg: 'var(--red-dim)', color: '#FCA5A5' },
    HIGH: { bg: 'var(--amber-dim)', color: '#FDE68A' },
    MEDIUM: { bg: 'rgba(59,130,246,0.1)', color: '#93C5FD' },
    LOW: { bg: 'rgba(34,197,94,0.1)', color: '#86EFAC' },
  };
  const c = cfg[severity] ?? { bg: 'rgba(255,255,255,0.05)', color: 'var(--text-3)' };
  return (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: c.bg, color: c.color }}>{severity}</span>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  const load = useCallback(async () => {
    try {
      const d = await fetchAnalytics();
      setData(d);
      setError(null);
      setLastRefresh(new Date());
    } catch {
      setError('Cannot connect to Orion backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  const maxService = data?.top_services[0]?.total ?? 1;

  const statusColors: Record<string, string> = {
    completed: '#22C55E', rejected: '#52525B', pending_approval: '#F59E0B',
    triggered: '#EF4444', researched: '#3B82F6', synthesized: '#8B5CF6',
    approved: '#3B82F6',
  };

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', color: 'var(--text)', fontFamily: 'var(--font-body)' }}>
      <NavBar />

      <div className="max-w-7xl mx-auto px-6 py-10">

        {/* ── Header ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)' }}>
              <BarChart2 className="w-5 h-5" style={{ color: '#3B82F6' }} />
            </div>
            <div>
              <h1 className="text-3xl font-bold leading-none" style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.01em' }}>
                Analytics
              </h1>
              <p className="text-sm mt-0.5" style={{ color: 'var(--text-2)' }}>
                Incident metrics, MTTR, resolution rates, and agent performance.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-xs" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
              Updated {formatRelativeTime(lastRefresh.toISOString())}
            </p>
            <button onClick={load} disabled={loading} className="btn btn-ghost btn-sm" style={{ color: 'var(--text-3)' }}>
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin-icon' : ''}`} />
            </button>
          </div>
        </div>

        {/* ── Error ── */}
        {error && (
          <div className="mb-8 p-4 rounded-xl flex items-center gap-3 text-sm"
            style={{ background: 'var(--red-dim)', border: '1px solid rgba(239,68,68,0.25)', color: '#FCA5A5' }}>
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {error} Start the backend with <code className="text-xs px-1.5 py-0.5 rounded ml-1"
              style={{ background: 'rgba(255,255,255,0.07)', fontFamily: 'var(--font-mono)' }}>
              uvicorn src.main:app --reload --port 8001
            </code>
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center py-32">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="w-8 h-8 animate-spin-icon" style={{ color: '#3B82F6' }} />
              <p style={{ color: 'var(--text-2)' }}>Loading analytics…</p>
            </div>
          </div>
        ) : data ? (
          <>
            {/* ── Hero Impact Banner ── */}
            <div
              className="mb-8 rounded-2xl p-6 sm:p-8"
              style={{
                background: 'linear-gradient(120deg, rgba(34,197,94,0.10), rgba(59,130,246,0.08) 55%, transparent)',
                border: '1px solid rgba(34,197,94,0.25)',
                position: 'relative', overflow: 'hidden',
              }}
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <Zap className="w-4 h-4" style={{ color: '#22C55E' }} />
                    <span className="text-xs font-bold uppercase tracking-widest" style={{ color: '#86EFAC', fontFamily: 'var(--font-mono)' }}>
                      Impact
                    </span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold leading-tight" style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.01em' }}>
                    {data.summary.speedup_factor ? (
                      <>Orion diagnoses incidents <span style={{ color: '#22C55E' }}>{data.summary.speedup_factor}× faster</span> than a human</>
                    ) : (
                      <>AI-speed incident diagnosis</>
                    )}
                  </h2>
                  <p className="text-sm mt-1.5 max-w-xl" style={{ color: 'var(--text-2)' }}>
                    From alert to a full root-cause analysis with a proposed fix — before an on-call engineer has even opened the dashboard.
                  </p>
                </div>

                <div className="flex items-center gap-5 flex-shrink-0">
                  <div className="text-center">
                    <p className="text-3xl sm:text-4xl font-bold leading-none" style={{ fontFamily: 'var(--font-display)', color: '#22C55E' }}>
                      {data.summary.mttd_display}
                    </p>
                    <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-3)' }}>Orion diagnosis</p>
                  </div>
                  <span className="text-xs font-bold" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>vs</span>
                  <div className="text-center">
                    <p className="text-3xl sm:text-4xl font-bold leading-none" style={{ fontFamily: 'var(--font-display)', color: 'var(--text-3)' }}>
                      {data.summary.human_baseline_display}
                    </p>
                    <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-3)' }}>human triage</p>
                  </div>
                </div>
              </div>
            </div>

            {/* ── KPI Strip ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <KpiCard
                icon={Activity}
                label="Total Incidents"
                value={data.summary.total_incidents}
                sub="all time in session"
                color="#3B82F6"
              />
              <KpiCard
                icon={CheckCircle2}
                label="AI Resolution Rate"
                value={`${data.summary.resolution_rate}%`}
                sub={`${data.summary.completed} of ${data.summary.total_incidents} fixed`}
                color="#22C55E"
                pulse={data.summary.resolution_rate > 80}
              />
              <KpiCard
                icon={Clock}
                label="Mean Time to Resolve"
                value={data.summary.mttr_display}
                sub={data.summary.mttr_seconds ? `${data.summary.mttr_seconds}s average` : 'No resolved incidents yet'}
                color="#F59E0B"
              />
              <KpiCard
                icon={ShieldAlert}
                label="Approval Rate"
                value={`${data.summary.approval_rate}%`}
                sub={`${data.summary.completed} approved · ${data.summary.rejected} rejected`}
                color="#8B5CF6"
              />
            </div>

            {/* ── Main Grid ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">

              {/* ── Top Services ── */}
              <div className="lg:col-span-2 card p-6">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" style={{ color: '#EF4444' }} />
                    <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                      Top Services by Incident Count
                    </h2>
                  </div>
                  <span className="badge badge-red" style={{ fontSize: 10 }}>{data.top_services.length} services</span>
                </div>

                {data.top_services.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center gap-3">
                    <Activity className="w-8 h-8" style={{ color: 'var(--text-3)' }} />
                    <div>
                      <p className="text-sm font-semibold mb-1" style={{ fontFamily: 'var(--font-display)' }}>No incidents yet</p>
                      <p className="text-xs" style={{ color: 'var(--text-2)' }}>Trigger some incidents from the Dashboard to see service breakdown.</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-5">
                    {data.top_services.map((svc, i) => {
                      const resRate = svc.total > 0 ? Math.round((svc.resolved / svc.total) * 100) : 0;
                      const colors = ['#EF4444', '#F59E0B', '#8B5CF6', '#3B82F6', '#06B6D4', '#22C55E'];
                      return (
                        <div key={svc.service}>
                          <HBar
                            label={svc.service}
                            value={svc.total}
                            max={maxService}
                            color={colors[i % colors.length]}
                            sub={`${svc.resolved} resolved (${resRate}%) · ${svc.severity_critical} critical`}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Right Column ── */}
              <div className="flex flex-col gap-5">

                {/* Severity Breakdown */}
                <div className="card p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Zap className="w-4 h-4" style={{ color: '#F59E0B' }} />
                    <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>Severity Breakdown</h2>
                  </div>
                  {Object.keys(data.severity_breakdown).length === 0 ? (
                    <p className="text-xs text-center py-6" style={{ color: 'var(--text-3)' }}>No incidents yet</p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {Object.entries(data.severity_breakdown)
                        .sort(([, a], [, b]) => b - a)
                        .map(([sev, count]) => {
                          const total = data.summary.total_incidents || 1;
                          const pct = Math.round((count / total) * 100);
                          const colors: Record<string, string> = {
                            CRITICAL: '#EF4444', HIGH: '#F59E0B', MEDIUM: '#3B82F6', LOW: '#22C55E',
                          };
                          return (
                            <div key={sev}>
                              <HBar label={sev} value={count} max={total} color={colors[sev] ?? '#6B7280'} sub={`${pct}% of total`} />
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* Agent Performance */}
                <div className="card p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <Cpu className="w-4 h-4" style={{ color: '#8B5CF6' }} />
                    <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>Agent Performance</h2>
                  </div>
                  <div className="flex flex-col gap-3">
                    {Object.entries(data.agent_performance).map(([key, agent]) => {
                      const agentColors: Record<string, string> = {
                        research_agent: '#06B6D4',
                        synthesis_agent: '#8B5CF6',
                        executor_agent: '#22C55E',
                      };
                      const color = agentColors[key] ?? '#3B82F6';
                      return (
                        <div
                          key={key}
                          className="flex items-center gap-3 p-3 rounded-xl"
                          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                        >
                          <div
                            className="w-2 h-8 rounded-full flex-shrink-0"
                            style={{ background: `linear-gradient(180deg, ${color}, ${color}40)` }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate" style={{ color: 'var(--text)' }}>{agent.name}</p>
                            <p className="text-[10px] mt-0.5" style={{ color, fontFamily: 'var(--font-mono)' }}>
                              {key === 'research_agent' && `${agent.searches_performed ?? 0} searches`}
                              {key === 'synthesis_agent' && `${agent.rcas_generated ?? 0} RCAs`}
                              {key === 'executor_agent' && `${((agent.actions_approved as number) ?? 0) + ((agent.actions_rejected as number) ?? 0)} decisions`}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </div>

            {/* ── Recent Incidents Table ── */}
            <div className="card overflow-hidden">
              <div className="px-6 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4" style={{ color: '#3B82F6' }} />
                  <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>Recent Activity</h2>
                </div>
                <span className="text-xs" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>last 10 incidents</span>
              </div>

              {data.recent_incidents.length === 0 ? (
                <div className="flex items-center justify-center py-12">
                  <p className="text-sm" style={{ color: 'var(--text-3)' }}>No incidents in this session.</p>
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Service</th>
                      <th>Severity</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                      <th style={{ textAlign: 'right' }}>When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_incidents.map((inc, i) => (
                      <motion.tr
                        key={inc.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05 }}
                      >
                        <td>
                          <code className="text-xs" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>#{inc.id}</code>
                        </td>
                        <td>
                          <span className="text-xs font-mono font-bold" style={{ color: '#818CF8' }}>{inc.service}</span>
                        </td>
                        <td>
                          <SevBadge severity={inc.severity} />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span
                            className="text-xs font-semibold px-2.5 py-1 rounded-full"
                            style={{
                              background: `${statusColors[inc.status] ?? '#3B82F6'}15`,
                              color: statusColors[inc.status] ?? '#3B82F6',
                              border: `1px solid ${statusColors[inc.status] ?? '#3B82F6'}30`,
                            }}
                          >
                            {inc.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="text-[10px]" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                            {formatRelativeTime(inc.created_at)}
                          </span>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* ── Summary Stats Row ── */}
            <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Active incidents', value: data.summary.active, color: data.summary.active > 0 ? '#EF4444' : '#22C55E' },
                { label: 'Awaiting approval', value: data.summary.pending_approval, color: data.summary.pending_approval > 0 ? '#F59E0B' : '#52525B' },
                { label: 'Operator approved', value: data.summary.completed, color: '#22C55E' },
                { label: 'Operator rejected', value: data.summary.rejected, color: '#52525B' },
              ].map(item => (
                <div key={item.label} className="card p-4 text-center">
                  <p className="text-2xl font-bold mb-1" style={{ fontFamily: 'var(--font-display)', color: item.color }}>{item.value}</p>
                  <p className="text-xs" style={{ color: 'var(--text-2)' }}>{item.label}</p>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
