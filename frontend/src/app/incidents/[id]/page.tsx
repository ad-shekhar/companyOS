'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { 
  ChevronLeft, 
  Terminal, 
  Cpu, 
  Clock, 
  Check, 
  X, 
  ShieldAlert, 
  BookOpen, 
  Activity, 
  FileText,
  AlertTriangle,
  Play,
  RotateCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchIncidentDetail, approveIncident, Incident } from '../../../utils/api';
import Link from 'next/link';

export default function IncidentCommandPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [incident, setIncident] = useState<Incident | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadIncidentDetail = async () => {
    try {
      const data = await fetchIncidentDetail(id);
      setIncident(data);
      setError(null);
    } catch (err: any) {
      console.error(err);
      setError("Failed to fetch incident details. The server may have restarted.");
    } finally {
      setLoading(false);
    }
  };

  // Poll state while the incident is executing/analyzing
  useEffect(() => {
    loadIncidentDetail();
    
    // Setup polling interval
    const interval = setInterval(() => {
      if (incident && (incident.status === 'completed' || incident.status === 'rejected')) {
        clearInterval(interval);
        return;
      }
      loadIncidentDetail();
    }, 2000);

    return () => clearInterval(interval);
  }, [id, incident?.status]);

  const handleDecision = async (decision: boolean) => {
    setActionLoading(true);
    try {
      const updated = await approveIncident(id, decision);
      setIncident(updated);
    } catch (err: any) {
      setError(err.message || "Failed to update incident approval state.");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#030408] flex items-center justify-center text-slate-400 font-mono">
        <div className="flex flex-col items-center gap-4">
          <RotateCw className="w-8 h-8 text-indigo-500 animate-spin" />
          <span>Syncing Command Console...</span>
        </div>
      </div>
    );
  }

  if (!incident) {
    return (
      <div className="min-h-screen bg-[#030408] flex items-center justify-center text-slate-400 font-mono">
        <div className="flex flex-col items-center gap-4 text-center max-w-md px-6">
          <ShieldAlert className="w-12 h-12 text-red-500" />
          <h2 className="text-xl font-bold text-white">Console Session Lost</h2>
          <p className="text-xs text-slate-400">The incident record does not exist or the backend server cache was reset.</p>
          <Link href="/" className="mt-4 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all">
            Return to Registry
          </Link>
        </div>
      </div>
    );
  }

  const nodes = [
    { name: 'Monitor Alert', id: 'monitor_node', label: 'Alert Ingested' },
    { name: 'Research DB', id: 'research_node', label: 'RAG Analysis' },
    { name: 'Synthesis RCA', id: 'synthesis_node', label: 'LLM Generation' },
    { name: 'Approval Policy', id: 'approval_node', label: 'Human-in-the-Loop' },
    { name: 'Action Execution', id: 'action_node', label: 'Remediation Run' }
  ];

  const getNodeStatus = (nodeId: string) => {
    const status = incident.status;
    const current = incident.current_node;

    if (status === 'completed' && nodeId === 'action_node') return 'success';
    if (status === 'rejected' && nodeId === 'action_node') return 'rejected';

    if (nodeId === current) {
      if (status === 'pending_approval') return 'active-warn';
      return 'active';
    }

    // Nodes sequence order checks
    const order = ['monitor_node', 'research_node', 'synthesis_node', 'approval_node', 'action_node'];
    const currentIndex = order.indexOf(current);
    const targetIndex = order.indexOf(nodeId);

    // If approval node is bypassed / incident rejected
    if (status === 'rejected' && targetIndex >= order.indexOf('action_node')) {
      return 'rejected';
    }

    if (targetIndex < currentIndex || status === 'completed') {
      return 'completed';
    }

    return 'pending';
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="border-b border-white/5 bg-slate-950/30 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-all">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <div className="h-4 w-px bg-white/10"></div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg text-white">Incident Command Console</span>
                <span className="font-mono text-xs text-slate-500">#{incident.id.substring(0, 8)}</span>
              </div>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase tracking-widest font-mono">
            {incident.service}
          </span>
        </div>
      </header>

      {/* Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 flex flex-col gap-6">
        
        {/* Error Alert */}
        {error && (
          <div className="p-4 bg-red-950/40 border border-red-500/30 rounded-xl text-red-300 text-sm flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Live Flow Timeline Banner */}
        <div className="glass-panel rounded-2xl p-6 border-white/5 bg-slate-950/10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 blur-3xl rounded-full"></div>
          
          <div className="flex items-center gap-2 mb-6">
            <Activity className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-extrabold tracking-wide text-slate-300 uppercase">LangGraph Execution Flow</h2>
          </div>

          {/* Node Grid representation */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 relative">
            {nodes.map((node, index) => {
              const nodeStatus = getNodeStatus(node.id);
              return (
                <div key={node.id} className="relative flex flex-col items-center">
                  
                  {/* Visual Node */}
                  <div className={`w-full p-4 rounded-xl border flex flex-col items-center justify-center text-center transition-all ${
                    nodeStatus === 'completed' ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300' :
                    nodeStatus === 'success' ? 'bg-emerald-950/40 border-emerald-500/60 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)]' :
                    nodeStatus === 'rejected' ? 'bg-red-950/20 border-red-900/50 text-red-400' :
                    nodeStatus === 'active' ? 'bg-cyan-950/30 border-cyan-400 text-cyan-200 shadow-[0_0_15px_rgba(6,182,212,0.2)]' :
                    nodeStatus === 'active-warn' ? 'bg-amber-950/30 border-amber-400 text-amber-200 shadow-[0_0_15px_rgba(245,158,11,0.2)]' :
                    'bg-slate-900/10 border-white/5 text-slate-500'
                  }`}>
                    {/* Node symbol/icon */}
                    <div className="mb-2">
                      {nodeStatus === 'completed' || nodeStatus === 'success' ? (
                        <Check className="w-5 h-5 text-emerald-400" />
                      ) : nodeStatus === 'rejected' ? (
                        <X className="w-5 h-5 text-red-500" />
                      ) : nodeStatus === 'active' || nodeStatus === 'active-warn' ? (
                        <Cpu className={`w-5 h-5 ${nodeStatus === 'active-warn' ? 'text-amber-400' : 'text-cyan-400'} animate-spin`} />
                      ) : (
                        <Clock className="w-5 h-5 text-slate-600" />
                      )}
                    </div>
                    
                    <span className="text-xs font-bold block">{node.name}</span>
                    <span className="text-[10px] text-slate-400 mt-1 font-mono tracking-tight">{node.label}</span>
                  </div>

                  {/* Connecting Line to next node (for Desktop Layout) */}
                  {index < 4 && (
                    <div className="hidden md:block absolute top-1/2 -right-2 w-4 h-[1px] bg-white/10 z-0"></div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 2 Column Details Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Column 1 & 2: Alert Details, RAG Findings, RCA Synthesis */}
          <div className="lg:col-span-2 flex flex-col gap-6">
            
            {/* Alert Payload Card */}
            <div className="glass-panel rounded-2xl p-6 border-white/5">
              <div className="flex items-center gap-2 mb-4">
                <ShieldAlert className="w-5 h-5 text-red-500" />
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-300">Raw Alert Telemetry</h2>
              </div>
              <div className="p-4 bg-slate-950/40 rounded-xl border border-white/5 font-mono text-xs">
                <div className="flex flex-col gap-2">
                  <div>
                    <span className="text-slate-500">{"{"}</span>
                  </div>
                  <div className="pl-4">
                    <span className="text-indigo-400">"alert_title"</span>: <span className="text-amber-300">"{incident.alert_title}"</span>,
                  </div>
                  <div className="pl-4">
                    <span className="text-indigo-400">"description"</span>: <span className="text-amber-300">"{incident.alert_description}"</span>,
                  </div>
                  <div className="pl-4">
                    <span className="text-indigo-400">"target_service"</span>: <span className="text-cyan-300">"{incident.service}"</span>,
                  </div>
                  <div className="pl-4">
                    <span className="text-indigo-400">"severity"</span>: <span className="text-red-400">"{incident.severity}"</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{"}"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* RAG Context Matched */}
            <div className="glass-panel rounded-2xl p-6 border-white/5">
              <div className="flex items-center gap-2 mb-4">
                <BookOpen className="w-5 h-5 text-indigo-400" />
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-300">Knowledge Graph Match (DataBrain RAG)</h2>
              </div>
              
              {incident.similar_incidents && incident.similar_incidents.length > 0 ? (
                <div className="flex flex-col gap-4">
                  {incident.similar_incidents.map((past, idx) => (
                    <div key={idx} className="p-4 bg-slate-950/20 border border-white/5 rounded-xl flex flex-col gap-2.5">
                      <div className="flex justify-between items-start">
                        <span className="text-xs font-bold text-slate-200">{past.title}</span>
                        <span className="text-[9px] font-mono font-bold bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">RAG Match #{idx+1}</span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed font-sans">{past.description}</p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-1.5 pt-3 border-t border-white/5 text-[11px] font-mono">
                        <div>
                          <span className="text-slate-500 font-bold">HISTORICAL RCA:</span>
                          <p className="text-slate-300 mt-1 leading-relaxed font-sans">{past.rca}</p>
                        </div>
                        <div>
                          <span className="text-slate-500 font-bold">MITIGATION APPLIED:</span>
                          <p className="text-slate-300 mt-1 leading-relaxed font-sans">{past.remediation_plan}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-white/5 rounded-xl font-mono">
                  {incident.status === 'triggered' ? 'Awaiting Monitor/RAG node retrieval step...' : 'No relevant historical incidents detected in local Qdrant collection.'}
                </div>
              )}
            </div>

            {/* RCA Synthesis */}
            <div className="glass-panel rounded-2xl p-6 border-white/5">
              <div className="flex items-center gap-2 mb-4">
                <FileText className="w-5 h-5 text-indigo-400" />
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-300">Generated Root Cause Analysis (RCA)</h2>
              </div>

              {incident.rca ? (
                <div className="p-5 bg-indigo-950/5 border border-indigo-500/10 rounded-xl text-sm leading-relaxed prose prose-invert font-sans text-slate-300">
                  <div className="whitespace-pre-line">{incident.rca}</div>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-white/5 rounded-xl font-mono">
                  Waiting for RAG synthesis and LLM formulation node...
                </div>
              )}
            </div>

          </div>

          {/* Column 3: HIL Approval and Remediation Action Console */}
          <div className="flex flex-col gap-6">
            
            {/* Policy Approval Gate */}
            {incident.status === 'pending_approval' && (
              <motion.div 
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="p-6 rounded-2xl bg-amber-500/5 border border-amber-500/20 shadow-[0_0_20px_rgba(245,158,11,0.05)]"
              >
                <div className="flex items-center gap-2 text-amber-400 mb-3">
                  <AlertTriangle className="w-5 h-5" />
                  <h3 className="text-sm font-extrabold uppercase tracking-wider">Approval Required</h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mb-6 font-sans">
                  The Incident Response Agent has triaged the alert and generated a remediation script. In accordance with corporate governance policies, administrative approval is required to run commands.
                </p>

                {incident.suggested_action && (
                  <div className="mb-6">
                    <span className="text-[10px] font-mono text-slate-500 font-bold block mb-1">PROPOSED COMMAND:</span>
                    <pre className="p-3.5 bg-slate-950 rounded-xl border border-white/5 font-mono text-xs text-cyan-400 overflow-x-auto">
                      <code>{incident.suggested_action}</code>
                    </pre>
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  <button
                    disabled={actionLoading}
                    onClick={() => handleDecision(true)}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-extrabold text-xs tracking-wide transition-all shadow-[0_0_15px_rgba(79,70,229,0.3)] flex items-center justify-center gap-1.5"
                  >
                    {actionLoading ? "Processing..." : (
                      <>
                        <Check className="w-4 h-4" /> Approve & Execute Fix
                      </>
                    )}
                  </button>
                  <button
                    disabled={actionLoading}
                    onClick={() => handleDecision(false)}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-slate-300 border border-slate-700 font-extrabold text-xs tracking-wide transition-all flex items-center justify-center gap-1.5"
                  >
                    <X className="w-4 h-4" /> Reject Remediation
                  </button>
                </div>
              </motion.div>
            )}

            {/* Simulated Execution Console Output */}
            {(incident.status === 'completed' || incident.status === 'rejected' || incident.status === 'approved') && (
              <div className="glass-panel rounded-2xl p-6 border-white/5 flex flex-col gap-4">
                <div className="flex items-center gap-2 text-indigo-400">
                  <Terminal className="w-4 h-4" />
                  <h3 className="text-sm font-extrabold uppercase tracking-wider">Action Remediation Log</h3>
                </div>

                <div className="p-4 bg-slate-950 rounded-xl border border-white/5 font-mono text-[11px] leading-relaxed text-slate-300 min-h-[150px] overflow-y-auto whitespace-pre-wrap">
                  {incident.status === 'approved' ? (
                    <div className="flex items-center gap-2 text-cyan-400">
                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Applying hot patch configuration changes...</span>
                    </div>
                  ) : (
                    incident.remediation_log || "No log generated."
                  )}
                </div>

                <div className="text-[10px] text-slate-500 flex justify-between font-mono">
                  <span>Target: AWS / Kubernetes Cluster 1</span>
                  <span>Exit Code: {incident.status === 'completed' ? '0' : '1'}</span>
                </div>
              </div>
            )}

            {/* Static proposed action if not in approval state */}
            {incident.status !== 'pending_approval' && incident.suggested_action && (
              <div className="glass-panel rounded-2xl p-6 border-white/5 flex flex-col gap-3">
                <span className="text-[10px] font-mono text-slate-500 font-bold block">REMEDIATION TARGET PLAN:</span>
                <pre className="p-3.5 bg-slate-950 rounded-xl border border-white/5 font-mono text-xs text-cyan-400 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  <code>{incident.suggested_action}</code>
                </pre>
              </div>
            )}

          </div>

        </div>

      </main>
    </div>
  );
}
