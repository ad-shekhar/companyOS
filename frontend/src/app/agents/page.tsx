'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Brain, Search, Wrench, CheckCircle2, ArrowRight, ChevronRight,
  Database, Cpu, Zap, ShieldCheck, GitBranch, Network, Activity,
  RotateCw, AlertTriangle
} from 'lucide-react';
import { motion } from 'framer-motion';
import NavBar from '../../components/NavBar';
import { fetchSystemStatus, SystemStatus } from '../../utils/api';

/* ── Agent definitions ── */
const AGENTS = [
  {
    id: 'supervisor',
    initials: 'SV',
    name: 'Supervisor Agent',
    tagline: 'The team lead — orchestrates every incident from start to finish',
    color: '#8B5CF6',
    colorDim: 'rgba(139,92,246,0.1)',
    icon: Brain,
    description: `Think of the Supervisor as your best on-call engineer — always awake, always calm. When an alert fires, the Supervisor immediately springs into action: it understands the alert, sends the right specialists to investigate, tracks every step, and holds the workflow at the approval gate until a human says "go".`,
    whatItDoes: [
      { icon: Network, text: 'Receives incoming alerts from PagerDuty and monitoring systems' },
      { icon: GitBranch, text: 'Decides which agent to send to each part of the investigation' },
      { icon: Activity, text: 'Maintains the full incident state throughout the lifecycle' },
      { icon: ShieldCheck, text: 'Triggers the human approval checkpoint before any fix is applied' },
    ],
    plainEnglish: "It's the coordinator. When something breaks, Supervisor wakes up, figures out what needs to happen, tells the other agents what to do, and makes sure nobody touches anything without your permission.",
    techStack: 'LangGraph StateGraph · MemorySaver checkpointing · Interrupt-before gates',
    stateKey: 'idle',
  },
  {
    id: 'research',
    initials: 'RS',
    name: 'Research Agent',
    tagline: 'The detective — searches all past incidents for matching patterns and fixes',
    color: '#06B6D4',
    colorDim: 'rgba(6,182,212,0.1)',
    icon: Search,
    description: `Every time an incident happens, the Research Agent searches your entire incident knowledge base to find similar problems that were solved before. It uses AI semantic search — not just keywords — so it finds relevant past incidents even when the wording is completely different.`,
    whatItDoes: [
      { icon: Database, text: 'Converts the alert into a vector embedding for semantic search' },
      { icon: Search, text: 'Queries Qdrant vector DB for the most similar past incidents' },
      { icon: CheckCircle2, text: 'Ranks matches by similarity score and extracts their root causes' },
      { icon: Brain, text: 'Passes the best matches to the Synthesis step for LLM analysis' },
    ],
    plainEnglish: "It's the historian. Before anyone tries to fix anything, Research checks if we've seen this problem before. Most issues are repeats — and fixing a known problem takes seconds instead of hours.",
    techStack: 'Qdrant vector DB · Google Gemini Embeddings · Cosine similarity search',
    stateKey: 'connected',
  },
  {
    id: 'executor',
    initials: 'EX',
    name: 'SRE Executor Agent',
    tagline: 'The fixer — safely applies approved fixes and verifies the service recovered',
    color: '#22C55E',
    colorDim: 'rgba(34,197,94,0.1)',
    icon: Wrench,
    description: `Once you've reviewed the AI's diagnosis and clicked "Approve", the Executor springs into action. It runs the approved remediation plan — restarting pods, updating configs, rotating secrets — and then checks that the service actually came back healthy before closing the incident.`,
    whatItDoes: [
      { icon: ShieldCheck, text: 'Only activates after human approval — never acts unilaterally' },
      { icon: Zap, text: 'Applies remediation: restarts pods, updates configs, rotates secrets' },
      { icon: Activity, text: 'Verifies service health metrics after the fix is applied' },
      { icon: CheckCircle2, text: 'Closes the incident and logs the full resolution timeline' },
    ],
    plainEnglish: "It's the hands. After you say OK, Executor carefully applies the fix, checks that everything actually worked, and writes up what it did. If you reject, it does nothing — your call always.",
    techStack: 'Simulated kubectl/Kubernetes · Health check polling · Audit log generation',
    stateKey: 'enforcing_gate_policy',
  },
];

/* ── How the pipeline works ── */
const PIPELINE = [
  { step: 1, label: 'Alert In',     desc: 'Monitoring fires an alert',          color: '#EF4444', nodeId: 'monitor_node' },
  { step: 2, label: 'Research',     desc: 'Historical incident search',          color: '#3B82F6', nodeId: 'research_node' },
  { step: 3, label: 'Diagnosis',    desc: 'AI generates RCA + fix plan',         color: '#8B5CF6', nodeId: 'synthesis_node' },
  { step: 4, label: 'Your Approval',desc: 'You review and approve or reject',   color: '#F59E0B', nodeId: 'approval_node' },
  { step: 5, label: 'Fix Applied',  desc: 'Executor applies approved changes',  color: '#22C55E', nodeId: 'action_node' },
];

function AgentStateDisplay({ stateKey, color }: { stateKey: string; color: string }) {
  const labels: Record<string, string> = {
    idle:                  'Idle · Listening for alerts',
    connected:             'Connected to Qdrant vector DB',
    enforcing_gate_policy: 'Gate enforced · Awaiting approval',
    degraded:              'Degraded · Check connection',
  };
  return (
    <div className="flex items-center gap-2 text-xs font-mono" style={{ fontFamily: 'var(--font-mono)' }}>
      <span className="dot" style={{ background: color, boxShadow: `0 0 6px ${color}`, animation: 'pulse-slow 2s ease-in-out infinite', width: 7, height: 7 }} />
      <span style={{ color: 'var(--text-2)' }}>{labels[stateKey] ?? stateKey}</span>
    </div>
  );
}

export default function AgentsPage() {
  const [sysStatus, setSysStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSystemStatus()
      .then(s => setSysStatus(s))
      .catch(() => {})
      .finally(() => setLoading(false));

    const t = setInterval(() => {
      fetchSystemStatus().then(s => setSysStatus(s)).catch(() => {});
    }, 6000);
    return () => clearInterval(t);
  }, []);

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', color: 'var(--text)', fontFamily: 'var(--font-body)' }}>
      <NavBar />

      <div className="max-w-7xl mx-auto px-6 py-12">

        {/* ── Page header ── */}
        <div className="mb-14 max-w-2xl">
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-5"
            style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)', color: '#86EFAC' }}
          >
            <Cpu className="w-3.5 h-3.5" />
            3 agents · always on
          </div>
          <h1
            className="text-4xl md:text-5xl font-bold mb-4 leading-tight"
            style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.02em' }}
          >
            Your AI Team
          </h1>
          <p className="text-lg leading-relaxed" style={{ color: 'var(--text-2)' }}>
            Three specialised AI agents that work together to detect, diagnose, and fix infrastructure incidents — 24 hours a day, 7 days a week, with your approval before any action is taken.
          </p>
        </div>

        {/* ── Pipeline overview ── */}
        <div
          className="rounded-2xl p-6 mb-14"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <h2
            className="text-sm font-bold mb-5 flex items-center gap-2"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--text-2)' }}
          >
            <GitBranch className="w-4 h-4" />
            How the 5-step pipeline works
          </h2>
          <div className="flex flex-col md:flex-row items-start md:items-center gap-3">
            {PIPELINE.map((p, idx) => (
              <div key={p.step} className="flex md:flex-col items-center gap-3 flex-1">
                <div className="flex md:flex-col items-center gap-3 flex-1 w-full">
                  <div
                    className="flex items-center gap-3 md:flex-col md:text-center"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-black flex-shrink-0"
                      style={{
                        background: `${p.color}18`,
                        border: `2px solid ${p.color}40`,
                        color: p.color,
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {p.step}
                    </div>
                    <div className="md:mt-2">
                      <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{p.label}</p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>{p.desc}</p>
                    </div>
                  </div>
                </div>
                {idx < PIPELINE.length - 1 && (
                  <ArrowRight
                    className="w-4 h-4 flex-shrink-0 hidden md:block"
                    style={{ color: 'var(--text-3)' }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ── Agent cards ── */}
        <div className="flex flex-col gap-8 mb-14">
          {AGENTS.map((agent, idx) => {
            const Icon = agent.icon;
            // Get live state from API if available
            const liveAgent = sysStatus?.agents.find(a => a.id === agent.id);
            const stateKey = liveAgent?.state ?? agent.stateKey;

            return (
              <motion.div
                key={agent.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                className="card overflow-hidden"
              >
                {/* Colored top accent */}
                <div style={{ height: 3, background: `linear-gradient(90deg, ${agent.color}, transparent)` }} />

                <div className="p-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Left: Identity + description */}
                  <div className="lg:col-span-2">
                    <div className="flex items-start gap-5 mb-6">
                      <div
                        className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-black flex-shrink-0"
                        style={{
                          background: agent.colorDim,
                          border: `2px solid ${agent.color}30`,
                          color: agent.color,
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        {agent.initials}
                      </div>
                      <div>
                        <h2
                          className="text-2xl font-bold mb-1"
                          style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.01em' }}
                        >
                          {agent.name}
                        </h2>
                        <p className="text-sm" style={{ color: 'var(--text-2)' }}>{agent.tagline}</p>
                        <div className="mt-3">
                          <AgentStateDisplay stateKey={stateKey} color={agent.color} />
                        </div>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed mb-5" style={{ color: 'var(--text-2)' }}>
                      {agent.description}
                    </p>

                    {/* Plain English box */}
                    <div
                      className="p-4 rounded-xl text-sm leading-relaxed"
                      style={{
                        background: `${agent.color}0A`,
                        border: `1px solid ${agent.color}20`,
                        color: 'var(--text-2)',
                      }}
                    >
                      <span className="font-semibold" style={{ color: agent.color }}>
                        In plain English:{' '}
                      </span>
                      {agent.plainEnglish}
                    </div>
                  </div>

                  {/* Right: What it does + tech */}
                  <div>
                    <h3
                      className="text-xs font-bold uppercase tracking-widest mb-4"
                      style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}
                    >
                      What it does
                    </h3>
                    <div className="flex flex-col gap-3 mb-6">
                      {agent.whatItDoes.map(({ icon: ItemIcon, text }, i) => (
                        <div key={i} className="flex items-start gap-3">
                          <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                            style={{ background: `${agent.color}15` }}
                          >
                            <ItemIcon className="w-3.5 h-3.5" style={{ color: agent.color }} />
                          </div>
                          <p className="text-sm" style={{ color: 'var(--text-2)', lineHeight: 1.5 }}>{text}</p>
                        </div>
                      ))}
                    </div>

                    {/* Tech stack */}
                    <div
                      className="p-3.5 rounded-xl"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    >
                      <p
                        className="text-[10px] font-bold uppercase tracking-widest mb-1.5"
                        style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}
                      >
                        Technical stack
                      </p>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: 'var(--text-2)', fontFamily: 'var(--font-mono)' }}
                      >
                        {agent.techStack}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* ── Approval gate explainer ── */}
        <div
          className="rounded-2xl p-8 mb-14"
          style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.2)' }}
        >
          <div className="flex items-start gap-5">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(245,158,11,0.12)' }}
            >
              <ShieldCheck className="w-6 h-6" style={{ color: '#F59E0B' }} />
            </div>
            <div>
              <h2
                className="text-xl font-bold mb-2"
                style={{ fontFamily: 'var(--font-display)', color: '#FDE68A' }}
              >
                The Human Approval Gate — why it matters
              </h2>
              <p className="text-sm leading-relaxed mb-3" style={{ color: 'var(--text-2)' }}>
                Between "AI figures out the fix" and "fix is applied", there's a mandatory checkpoint: <strong style={{ color: '#FDE68A' }}>you</strong>. The AI never runs commands autonomously — it always shows you exactly what it plans to do and waits for your explicit approval.
              </p>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
                This isn't just a safety feature — it's also a learning tool. You can see the AI's reasoning, validate it, and build confidence over time. As you approve more fixes, you'll find the AI gets faster and more accurate on similar future incidents.
              </p>
            </div>
          </div>
        </div>

        {/* ── CTA ── */}
        <div className="text-center">
          <p className="text-sm mb-5" style={{ color: 'var(--text-2)' }}>
            Want to see the agents in action?
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/dashboard" className="btn btn-primary">
              Go to Dashboard <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/" className="btn btn-secondary">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
