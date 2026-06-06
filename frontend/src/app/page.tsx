'use client';

import { useEffect, useState } from 'react';
import { 
  ShieldAlert, 
  Server, 
  Activity, 
  Cpu, 
  CheckCircle, 
  Clock, 
  ArrowRight, 
  AlertTriangle, 
  RefreshCw, 
  Play,
  CheckCircle2,
  XCircle,
  HelpCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchIncidents, triggerIncident, Incident, TriggerPayload } from '../utils/api';
import Link from 'next/link';

const MOCK_ALERT_TEMPLATES: TriggerPayload[] = [
  {
    alert_title: "CRITICAL: Database connection pool exhausted on service: user-profile-service",
    alert_description: "High rate of 500 internal server errors on user profile GET endpoints. Max pool size (100) exceeded.",
    service: "user-profile-service",
    severity: "CRITICAL"
  },
  {
    alert_title: "WARNING: Redis memory usage exceeded 95% on cache-redis-0",
    alert_description: "Cache evicted warnings and latency spike on user session token validation. Out of memory risk high.",
    service: "auth-service",
    severity: "HIGH"
  },
  {
    alert_title: "CRITICAL: Pod billing-service OOMKilled",
    alert_description: "Container terminated with exit code 137 (Out of Memory) during monthly invoice run.",
    service: "billing-service",
    severity: "CRITICAL"
  },
  {
    alert_title: "CRITICAL: SSL Handshake Failed for gateway.companyos.internal",
    alert_description: "Certificate Expired. Direct connection gateway rejected by clients. Inter-service TLS failing.",
    service: "api-gateway",
    severity: "CRITICAL"
  },
  {
    alert_title: "HIGH: Stripe payment API response latency > 5000ms",
    alert_description: "Checkout completions dropping due to Stripe regional endpoint latency. Outbound client timing out.",
    service: "checkout-service",
    severity: "HIGH"
  }
];

export default function DashboardPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'resolved'>('all');
  const [error, setError] = useState<string | null>(null);

  const loadIncidents = async () => {
    try {
      const data = await fetchIncidents();
      // Sort by latest (we don't have timestamps, so reverse order of trigger or custom sort)
      setIncidents(data.reverse());
      setError(null);
    } catch (err: any) {
      console.error(err);
      setError("Failed to fetch active incidents from backend. Make sure the FastAPI backend is running.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIncidents();
    const interval = setInterval(loadIncidents, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSimulate = async (template: TriggerPayload) => {
    setTriggering(template.service);
    try {
      const newIncident = await triggerIncident(template);
      // Automatically redirect or refresh
      await loadIncidents();
      // Open the incident command view
      window.location.href = `/incidents/${newIncident.id}`;
    } catch (err: any) {
      setError(err.message || "Failed to trigger incident simulator.");
    } finally {
      setTriggering(null);
    }
  };

  const getStatusBadge = (status: Incident['status']) => {
    switch (status) {
      case 'triggered':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-red-950/50 text-red-400 border border-red-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse-glow"></span>
            Triggered
          </span>
        );
      case 'researched':
      case 'synthesized':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-cyan-950/50 text-cyan-400 border border-cyan-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse-glow"></span>
            Analyzing
          </span>
        );
      case 'pending_approval':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-amber-950/50 text-amber-400 border border-amber-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse-glow"></span>
            Approval Gate
          </span>
        );
      case 'approved':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-indigo-950/50 text-indigo-400 border border-indigo-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse-glow"></span>
            Executing Fix
          </span>
        );
      case 'completed':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-emerald-950/50 text-emerald-400 border border-emerald-800/40">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Remediated
          </span>
        );
      case 'rejected':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-slate-900 text-slate-400 border border-slate-700">
            <XCircle className="w-3.5 h-3.5" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold bg-slate-800 text-slate-400">
            {status}
          </span>
        );
    }
  };

  const getSeverityBadge = (sev: string) => {
    if (sev === 'CRITICAL') {
      return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30">CRITICAL</span>;
    }
    return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">HIGH</span>;
  };

  const filteredIncidents = incidents.filter(inc => {
    if (activeTab === 'active') return inc.status !== 'completed' && inc.status !== 'rejected';
    if (activeTab === 'resolved') return inc.status === 'completed' || inc.status === 'rejected';
    return true;
  });

  const activeIncidentsCount = incidents.filter(inc => inc.status !== 'completed' && inc.status !== 'rejected').length;
  const resolvedIncidentsCount = incidents.filter(inc => inc.status === 'completed' || inc.status === 'rejected').length;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="border-b border-white/5 bg-slate-950/30 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-indigo-600 to-cyan-400 flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(99,102,241,0.4)]">
              Ω
            </div>
            <div>
              <span className="font-extrabold text-lg bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">CompanyOS</span>
              <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider bg-indigo-500/20 text-indigo-300 uppercase border border-indigo-500/30">Enterprise v0.1</span>
            </div>
          </div>

          <div className="flex items-center gap-6 text-sm text-slate-400">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse-glow"></span>
              <span>Backend Connection: Online</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 flex flex-col gap-8">
        
        {/* Error alert banner */}
        {error && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 bg-red-950/40 border border-red-500/30 rounded-xl text-red-300 text-sm flex items-center gap-3"
          >
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <div className="flex-1">
              <strong>Backend Offline Warning:</strong> {error}
            </div>
            <button 
              onClick={loadIncidents}
              className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-200 flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reconnect
            </button>
          </motion.div>
        )}

        {/* Telemetry Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between h-32">
            <div className="flex justify-between items-start">
              <span className="text-sm text-slate-400 font-medium">Autonomous Agents</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                <Cpu className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-extrabold tracking-tight">3 Active</span>
              <p className="text-[10px] text-slate-500 mt-1">Supervisor, RAG Research, Executor</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between h-32">
            <div className="flex justify-between items-start">
              <span className="text-sm text-slate-400 font-medium">Approval Policy</span>
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-extrabold tracking-tight">HIL Enforced</span>
              <p className="text-[10px] text-slate-500 mt-1">Human-in-the-loop validation active</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between h-32">
            <div className="flex justify-between items-start">
              <span className="text-sm text-slate-400 font-medium">Active Incidents</span>
              <div className="w-8 h-8 rounded-lg bg-red-500/10 text-red-400 flex items-center justify-center">
                <ShieldAlert className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-extrabold tracking-tight">{activeIncidentsCount}</span>
              <p className="text-[10px] text-slate-500 mt-1">Requires triage or approval response</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 flex flex-col justify-between h-32">
            <div className="flex justify-between items-start">
              <span className="text-sm text-slate-400 font-medium">Successfully Resolved</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                <CheckCircle className="w-4 h-4" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-extrabold tracking-tight">{resolvedIncidentsCount}</span>
              <p className="text-[10px] text-slate-500 mt-1">100% closed loop verification rate</p>
            </div>
          </div>
        </div>

        {/* Lower Dashboard Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left / Center Column: Incident Simulator & Incident List */}
          <div className="lg:col-span-2 flex flex-col gap-6">
            
            {/* Simulation controls */}
            <div className="glass-panel rounded-2xl p-6 border-white/5">
              <div className="flex items-center gap-2 mb-4">
                <Play className="w-5 h-5 text-indigo-400" />
                <h2 className="text-lg font-bold text-white">Incident Trigger Simulator</h2>
              </div>
              <p className="text-sm text-slate-400 mb-6">
                Trigger a mock PagerDuty notification to watch the CompanyOS LangGraph agents ingest, research matching telemetry, and synthesize remediation steps.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MOCK_ALERT_TEMPLATES.map((template, idx) => (
                  <button
                    key={idx}
                    disabled={triggering !== null}
                    onClick={() => handleSimulate(template)}
                    className="glass-panel glass-panel-glow-indigo rounded-xl p-4 text-left border-white/5 bg-slate-900/20 hover:bg-slate-900/50 transition-all flex flex-col justify-between gap-3 group relative overflow-hidden"
                  >
                    <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 blur-xl group-hover:bg-indigo-500/10 rounded-full transition-all duration-500"></div>
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-semibold text-indigo-300 font-mono tracking-wide uppercase">{template.service}</span>
                        {getSeverityBadge(template.severity)}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-200 line-clamp-1 group-hover:text-white transition-colors">{template.alert_title}</h3>
                      <p className="text-xs text-slate-400 line-clamp-2 mt-1">{template.alert_description}</p>
                    </div>
                    
                    <div className="flex items-center gap-1 text-xs text-indigo-400 font-bold self-end mt-2 group-hover:translate-x-1 transition-transform">
                      {triggering === template.service ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Triggering...</span>
                        </>
                      ) : (
                        <>
                          <span>Deploy Agent</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Incidents Table */}
            <div className="glass-panel rounded-2xl border-white/5 overflow-hidden flex flex-col">
              <div className="p-6 border-b border-white/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Execution Registry</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Telemetry and state registry of all agent executions.</p>
                </div>
                
                {/* Tabs */}
                <div className="flex bg-slate-950/40 p-1 rounded-lg border border-white/5 self-end">
                  <button 
                    onClick={() => setActiveTab('all')} 
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${activeTab === 'all' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                  >
                    All
                  </button>
                  <button 
                    onClick={() => setActiveTab('active')} 
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${activeTab === 'active' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                  >
                    Active
                  </button>
                  <button 
                    onClick={() => setActiveTab('resolved')} 
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${activeTab === 'resolved' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                  >
                    Resolved
                  </button>
                </div>
              </div>

              {/* Incidents List Container */}
              <div className="flex-1 overflow-x-auto min-h-[250px]">
                {loading ? (
                  <div className="flex flex-col items-center justify-center gap-3 h-64 text-slate-500">
                    <RefreshCw className="w-6 h-6 animate-spin text-indigo-500" />
                    <span className="text-sm font-semibold font-mono">Loading active incidents...</span>
                  </div>
                ) : filteredIncidents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 h-64 text-slate-500">
                    <ShieldAlert className="w-8 h-8 text-slate-600" />
                    <span className="text-sm">No incidents in database yet. Try triggering a simulation above!</span>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/5 bg-slate-950/20 text-slate-400 text-xs font-bold font-mono">
                        <th className="py-3.5 px-6">Incident ID / Service</th>
                        <th className="py-3.5 px-6">Alert Context</th>
                        <th className="py-3.5 px-6 text-center">Status</th>
                        <th className="py-3.5 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      <AnimatePresence initial={false}>
                        {filteredIncidents.map((inc) => (
                          <motion.tr 
                            key={inc.id}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="hover:bg-white/[0.01] transition-all group"
                          >
                            <td className="py-4 px-6">
                              <div className="flex flex-col gap-1">
                                <span className="font-mono text-xs text-slate-400 tracking-tight group-hover:text-slate-200 transition-colors">
                                  {inc.id.substring(0, 8)}...
                                </span>
                                <span className="text-xs font-extrabold text-indigo-400 font-mono tracking-wide uppercase">
                                  {inc.service}
                                </span>
                              </div>
                            </td>
                            <td className="py-4 px-6 max-w-sm">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-xs font-bold text-slate-200 line-clamp-1">{inc.alert_title}</span>
                                <span className="text-[11px] text-slate-400 line-clamp-1">{inc.alert_description}</span>
                              </div>
                            </td>
                            <td className="py-4 px-6 text-center align-middle">
                              <div className="flex justify-center">
                                {getStatusBadge(inc.status)}
                              </div>
                            </td>
                            <td className="py-4 px-6 text-right align-middle">
                              <Link 
                                href={`/incidents/${inc.id}`}
                                className="inline-flex items-center gap-1 text-xs font-extrabold text-indigo-400 hover:text-indigo-300 transition-colors"
                              >
                                {inc.status === 'pending_approval' ? 'Triage & Approve' : 'Inspect Details'}
                                <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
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

          </div>

          {/* Right Column: Agent Swarm status & Knowledge Graph Seeding Info */}
          <div className="flex flex-col gap-6">
            
            {/* Agent Swarm status visualization */}
            <div className="glass-panel rounded-2xl p-6 border-white/5">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <Cpu className="w-5 h-5 text-indigo-400" /> Agent Swarm Telemetry
              </h2>
              
              <div className="flex flex-col gap-4">
                
                {/* Supervisor Agent */}
                <div className="p-4 rounded-xl bg-indigo-950/20 border border-indigo-900/30 flex gap-3.5 items-start">
                  <div className="w-9 h-9 rounded-lg bg-indigo-500/10 flex items-center justify-center font-bold text-indigo-300 shrink-0 border border-indigo-500/20">
                    SV
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white">Supervisor Agent</h3>
                    <p className="text-[11px] text-slate-400 mt-1">Orchestrates workflows, tracks LangGraph state parameters, and directs routing based on graph checkpoints.</p>
                    <span className="inline-flex items-center gap-1.5 mt-2.5 text-[9px] font-extrabold tracking-wider bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded uppercase border border-indigo-500/30">
                      State: Idle / Listening
                    </span>
                  </div>
                </div>

                {/* Research Agent */}
                <div className="p-4 rounded-xl bg-cyan-950/20 border border-cyan-900/30 flex gap-3.5 items-start">
                  <div className="w-9 h-9 rounded-lg bg-cyan-500/10 flex items-center justify-center font-bold text-cyan-300 shrink-0 border border-cyan-500/20">
                    RS
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white">Research Agent (DataBrain RAG)</h3>
                    <p className="text-[11px] text-slate-400 mt-1">Queries the local Qdrant Vector database using alert embeddings to locate root cause fixes from historic alert data.</p>
                    <span className="inline-flex items-center gap-1.5 mt-2.5 text-[9px] font-extrabold tracking-wider bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded uppercase border border-cyan-500/30">
                      State: Connected (Qdrant)
                    </span>
                  </div>
                </div>

                {/* Action Executor */}
                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-900/30 flex gap-3.5 items-start">
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/10 flex items-center justify-center font-bold text-emerald-300 shrink-0 border border-emerald-500/20">
                    EX
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-white">Action Executioner (SRE Agent)</h3>
                    <p className="text-[11px] text-slate-400 mt-1">Applies system updates, script configurations, restarts Kubernetes pods, and verifies health metrics after remediation.</p>
                    <span className="inline-flex items-center gap-1.5 mt-2.5 text-[9px] font-extrabold tracking-wider bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded uppercase border border-emerald-500/30">
                      State: Enforcing Gate Policy
                    </span>
                  </div>
                </div>

              </div>
            </div>

            {/* Knowledge Graph Vector Seeding Details */}
            <div className="glass-panel rounded-2xl p-6 border-white/5">
              <h2 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                <Server className="w-4 h-4 text-indigo-400" /> DataBrain Seed Registry
              </h2>
              <p className="text-[11px] text-slate-400 mb-4 leading-relaxed">
                The mock knowledge graph (vector database) is pre-seeded with historical alert resolutions. When an alert triggers, RAG retrieves these:
              </p>
              
              <ul className="text-[10px] space-y-2.5 font-mono text-slate-400">
                <li className="flex gap-2">
                  <span className="text-cyan-400">✓</span>
                  <span>user-profile-service database connection leaks</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-cyan-400">✓</span>
                  <span>auth-service Redis TTL exhaustion fixes</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-cyan-400">✓</span>
                  <span>billing-service container resource memory bounds</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-cyan-400">✓</span>
                  <span>cert-manager Cloudflare DNS credential updates</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-cyan-400">✓</span>
                  <span>checkout-service Stripe region outage configurations</span>
                </li>
              </ul>
            </div>

          </div>

        </div>

      </main>

      <footer className="mt-auto py-6 border-t border-white/5 bg-slate-950/20 text-center text-xs text-slate-500 font-mono">
        CompanyOS Agent Swarm Core. Built with FastAPI, LangGraph, Qdrant, and Next.js.
      </footer>
    </div>
  );
}
