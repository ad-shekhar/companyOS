'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowRight, ShieldAlert, Brain, CheckCircle2, Clock,
  Zap, Database, Lock, AlertTriangle, ChevronRight,
  Terminal, Activity, TrendingUp, Star
} from 'lucide-react';
import { fetchSystemStatus } from '../utils/api';

/* ── Animated hero demo ── */
const DEMO_STEPS = [
  {
    id: 0,
    icon: '🚨',
    label: 'Alert Received',
    text: 'CRITICAL: Database connection pool exhausted on user-profile-service',
    meta: '0ms',
    color: 'red' as const,
    detail: 'High rate of 500 errors · Max pool size exceeded',
  },
  {
    id: 1,
    icon: '🔍',
    label: 'AI Researching',
    text: 'Searching 5 historical incidents for similar patterns…',
    meta: '210ms',
    color: 'blue' as const,
    detail: 'DataBrain knowledge graph query · Qdrant vector search',
  },
  {
    id: 2,
    icon: '📚',
    label: 'Match Found',
    text: '2 similar incidents found (94% similarity match)',
    meta: '380ms',
    color: 'blue' as const,
    detail: 'Past fix: Missing finally block caused connection leak',
  },
  {
    id: 3,
    icon: '🧠',
    label: 'Diagnosis Ready',
    text: 'Root cause identified · Fix plan generated',
    meta: '1.4s',
    color: 'violet' as const,
    detail: 'Restart pods + apply session handler hot-fix',
  },
  {
    id: 4,
    icon: '⏳',
    label: 'Waiting for You',
    text: 'Fix plan ready · Waiting for your approval',
    meta: '1.8s',
    color: 'amber' as const,
    detail: 'No changes made yet · You\'re in control',
  },
  {
    id: 5,
    icon: '✅',
    label: 'Fixed!',
    text: 'Fix applied · Service healthy · 0 errors/min',
    meta: '2.1s',
    color: 'green' as const,
    detail: 'Incident resolved · Team notified · Case closed',
  },
];

const COLOR_MAP = {
  red:    { bg: 'rgba(239,68,68,0.08)',    border: 'rgba(239,68,68,0.2)',    text: '#FCA5A5', dot: '#EF4444' },
  blue:   { bg: 'rgba(59,130,246,0.08)',   border: 'rgba(59,130,246,0.2)',   text: '#93C5FD', dot: '#3B82F6' },
  violet: { bg: 'rgba(139,92,246,0.08)',   border: 'rgba(139,92,246,0.2)',   text: '#C4B5FD', dot: '#8B5CF6' },
  amber:  { bg: 'rgba(245,158,11,0.08)',   border: 'rgba(245,158,11,0.2)',   text: '#FDE68A', dot: '#F59E0B' },
  green:  { bg: 'rgba(34,197,94,0.08)',    border: 'rgba(34,197,94,0.2)',    text: '#86EFAC', dot: '#22C55E' },
};

function DemoTerminal() {
  const [activeStep, setActiveStep] = useState(0);
  const [visibleSteps, setVisibleSteps] = useState<number[]>([0]);

  useEffect(() => {
    const timings = [0, 900, 1800, 2700, 3600, 4500];
    const timers: ReturnType<typeof setTimeout>[] = [];

    DEMO_STEPS.forEach((_, idx) => {
      const t = setTimeout(() => {
        setVisibleSteps(v => [...v, idx]);
        setActiveStep(idx);
      }, timings[idx] ?? idx * 900);
      timers.push(t);
    });

    // Reset and loop
    const reset = setTimeout(() => {
      setVisibleSteps([0]);
      setActiveStep(0);
    }, 7500);
    timers.push(reset);

    return () => timers.forEach(clearTimeout);
  }, [activeStep > 4 ? activeStep : 0]); // re-trigger when reset

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ background: '#0A0A0D', border: '1px solid rgba(255,255,255,0.1)' }}
    >
      {/* Window chrome */}
      <div
        className="flex items-center gap-2 px-5 py-3.5"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}
      >
        <div className="flex gap-1.5">
          <span className="w-3 h-3 rounded-full" style={{ background: '#FF5F57' }} />
          <span className="w-3 h-3 rounded-full" style={{ background: '#FFBD2E' }} />
          <span className="w-3 h-3 rounded-full" style={{ background: '#28C840' }} />
        </div>
        <div className="flex-1 flex justify-center">
          <span className="text-xs" style={{ fontFamily: 'var(--font-mono)', color: '#52525B' }}>
            companyos — incident-response
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="dot dot-green animate-pulse-slow" style={{ width: 6, height: 6 }} />
          <span className="text-xs" style={{ color: '#86EFAC', fontFamily: 'var(--font-mono)' }}>live</span>
        </div>
      </div>

      {/* Steps */}
      <div className="p-5 space-y-3 min-h-[340px]">
        {DEMO_STEPS.map((step, idx) => {
          if (!visibleSteps.includes(idx)) return null;
          const c = COLOR_MAP[step.color];
          const isLatest = idx === activeStep && idx === visibleSteps.length - 1;

          return (
            <div
              key={idx}
              className="rounded-xl p-3.5 animate-fade-up"
              style={{ background: c.bg, border: `1px solid ${c.border}` }}
            >
              <div className="flex items-start gap-3">
                <span className="text-lg leading-none mt-0.5 flex-shrink-0">{step.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold" style={{ color: c.text }}>{step.label}</span>
                    <span
                      className="text-[10px]"
                      style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-3)' }}
                    >
                      {step.meta}
                    </span>
                  </div>
                  <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>{step.text}</p>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>{step.detail}</p>
                </div>
              </div>
            </div>
          );
        })}

        {/* Cursor at end */}
        {visibleSteps.length === DEMO_STEPS.length && (
          <div className="flex items-center gap-2 pt-1">
            <span style={{ fontFamily: 'var(--font-mono)', color: '#3B82F6', fontSize: 12 }}>$</span>
            <span
              style={{
                display: 'inline-block', width: 8, height: 16,
                background: '#3B82F6', animation: 'blink 1s step-end infinite',
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* ── How It Works steps ── */
const HOW_STEPS = [
  {
    num: '01',
    icon: AlertTriangle,
    title: 'Alert fires',
    desc: 'Something breaks in your infrastructure — a database goes down, a pod crashes, a certificate expires. Your monitoring system fires an alert.',
    color: '#EF4444',
  },
  {
    num: '02',
    icon: Brain,
    title: 'AI investigates',
    desc: 'CompanyOS deploys an AI team that instantly researches the problem, checks historical fixes, and writes a full diagnosis with a fix plan — in seconds.',
    color: '#3B82F6',
  },
  {
    num: '03',
    icon: Lock,
    title: 'You approve',
    desc: "The AI shows you exactly what it wants to do and waits for your OK. Nothing gets changed without your permission. You're always in control.",
    color: '#F59E0B',
  },
  {
    num: '04',
    icon: CheckCircle2,
    title: 'Fixed automatically',
    desc: 'Once approved, CompanyOS applies the fix, verifies the service is healthy, logs everything, and closes the incident. Done.',
    color: '#22C55E',
  },
];

/* ── Feature cards ── */
const FEATURES = [
  {
    icon: Zap,
    title: 'Responds in seconds',
    desc: "While a human engineer would take 5–30 minutes just to understand the problem, CompanyOS has a diagnosis ready in under 3 seconds.",
    color: '#F59E0B',
  },
  {
    icon: Brain,
    title: 'Learns from history',
    desc: "Every incident is stored in a knowledge graph. When similar problems happen again, CompanyOS finds the past fix and adapts it — getting smarter over time.",
    color: '#3B82F6',
  },
  {
    icon: Lock,
    title: 'Human approval gate',
    desc: "AI never acts alone. Every proposed fix sits at an approval gate waiting for your sign-off. You get full context, then decide. No surprises.",
    color: '#22C55E',
  },
  {
    icon: Activity,
    title: 'Full audit trail',
    desc: "Every action is logged with timestamps. Who approved what, when the fix was applied, what changed — a complete record you can always look back at.",
    color: '#8B5CF6',
  },
  {
    icon: Database,
    title: 'Self-improving knowledge base',
    desc: "Root cause analyses, remediation plans, and outcomes are stored and vectorized for future retrieval. Your knowledge base grows with every incident.",
    color: '#06B6D4',
  },
  {
    icon: TrendingUp,
    title: 'Real-time dashboards',
    desc: "See every incident, its current status, what the AI found, and what was done — all in one place. Your team always knows what's happening.",
    color: '#EC4899',
  },
];

/* ── Agent cards ── */
const AGENTS = [
  {
    initials: 'SV',
    name: 'Supervisor Agent',
    role: 'Orchestrates everything',
    color: '#8B5CF6',
    colorDim: 'rgba(139,92,246,0.12)',
    desc: "The team lead. It receives the alert, coordinates the other agents, tracks progress through each step, and ensures the right thing happens at the right time.",
    capabilities: [
      'Receives and parses incoming alerts',
      'Routes tasks to specialist agents',
      'Maintains incident state throughout lifecycle',
      'Triggers the human approval checkpoint',
    ],
    status: 'Idle · Listening for alerts',
    statusColor: 'var(--text-3)',
  },
  {
    initials: 'RS',
    name: 'Research Agent',
    role: 'The detective',
    color: '#06B6D4',
    colorDim: 'rgba(6,182,212,0.12)',
    desc: "Searches your entire incident history for similar problems and their solutions. Uses semantic AI search (not just keyword matching) to find the most relevant past fixes.",
    capabilities: [
      'Searches 1000s of past incidents instantly',
      'Ranks matches by similarity score',
      'Extracts root causes from historical data',
      'Provides context to the diagnosis agent',
    ],
    status: 'Connected · Qdrant vector DB',
    statusColor: '#86EFAC',
  },
  {
    initials: 'EX',
    name: 'SRE Executor Agent',
    role: 'The fixer',
    color: '#22C55E',
    colorDim: 'rgba(34,197,94,0.12)',
    desc: "Once you approve the plan, this agent applies the fix: restarts pods, updates configs, rotates certificates, adjusts resource limits — then verifies the service recovered.",
    capabilities: [
      'Applies approved remediation scripts',
      'Restarts Kubernetes pods and services',
      'Updates configuration and secrets',
      'Verifies service health post-fix',
    ],
    status: 'Enforcing approval gate',
    statusColor: '#93C5FD',
  },
];

/* ── Main component ── */
export default function LandingPage() {
  const [stats, setStats] = useState<{ total: number; resolved: number } | null>(null);

  useEffect(() => {
    fetchSystemStatus()
      .then(s => setStats({ total: s.total_incidents, resolved: s.resolved_incidents }))
      .catch(() => {});
  }, []);

  return (
    <div style={{ background: 'var(--bg)', color: 'var(--text)', fontFamily: 'var(--font-body)' }}>

      {/* ══════════ NAVBAR ══════════ */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 h-16 flex items-center"
        style={{
          background: 'rgba(9,9,11,0.9)',
          backdropFilter: 'blur(24px)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div className="max-w-7xl mx-auto px-6 w-full flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-white text-sm"
              style={{ background: 'linear-gradient(135deg, #3B82F6, #8B5CF6)' }}
            >
              Ω
            </div>
            <span
              className="font-bold text-[17px]"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
            >
              CompanyOS
            </span>
          </div>

          {/* Nav links */}
          <div className="hidden md:flex items-center gap-1">
            <a
              href="#how-it-works"
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{ color: 'var(--text-2)' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-2)')}
            >
              How it works
            </a>
            <a
              href="#agents"
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{ color: 'var(--text-2)' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-2)')}
            >
              AI Agents
            </a>
          </div>

          {/* CTA */}
          <Link href="/dashboard" className="btn btn-primary btn-sm">
            Open Dashboard <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </nav>

      {/* ══════════ HERO ══════════ */}
      <section className="pt-40 pb-28 px-6 relative overflow-hidden">
        {/* Background blobs */}
        <div
          className="absolute pointer-events-none"
          style={{
            top: '-100px', left: '-100px', width: '600px', height: '600px',
            background: 'radial-gradient(circle, rgba(59,130,246,0.08) 0%, transparent 70%)',
            borderRadius: '50%',
          }}
        />
        <div
          className="absolute pointer-events-none"
          style={{
            top: '-60px', right: '-80px', width: '500px', height: '500px',
            background: 'radial-gradient(circle, rgba(139,92,246,0.07) 0%, transparent 70%)',
            borderRadius: '50%',
          }}
        />

        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            {/* Left: Copy */}
            <div>
              {/* Tag */}
              <div
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium mb-8"
                style={{
                  background: 'rgba(59,130,246,0.1)',
                  border: '1px solid rgba(59,130,246,0.25)',
                  color: '#93C5FD',
                }}
              >
                <span className="dot dot-blue animate-pulse-slow" style={{ width: 6, height: 6 }} />
                AI-Powered Incident Response
              </div>

              {/* Headline */}
              <h1
                className="text-5xl md:text-6xl font-bold leading-tight mb-6"
                style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.02em' }}
              >
                Your servers break.
                <br />
                <span className="gradient-text">AI fixes them.</span>
              </h1>

              {/* Subheadline */}
              <p
                className="text-lg md:text-xl leading-relaxed mb-10"
                style={{ color: 'var(--text-2)', maxWidth: '520px' }}
              >
                CompanyOS monitors your infrastructure 24/7 and deploys an AI agent team that automatically diagnoses issues and applies fixes —{' '}
                <span style={{ color: 'var(--text)' }}>always waiting for your approval</span> before touching anything.
              </p>

              {/* CTAs */}
              <div className="flex flex-wrap gap-4 mb-12">
                <Link href="/dashboard" className="btn btn-primary btn-lg">
                  Try the Live Demo <ArrowRight className="w-4 h-4" />
                </Link>
                <a href="#how-it-works" className="btn btn-secondary btn-lg">
                  See How It Works
                </a>
              </div>

              {/* Trust bar */}
              {stats && stats.total > 0 ? (
                <div
                  className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm"
                  style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }}
                >
                  <CheckCircle2 className="w-4 h-4" style={{ color: '#22C55E', flexShrink: 0 }} />
                  <span style={{ color: '#86EFAC' }}>
                    <strong>{stats.resolved}</strong> of {stats.total} incidents auto-resolved in this session
                  </span>
                </div>
              ) : (
                <div
                  className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm"
                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' }}
                >
                  <Star className="w-4 h-4" style={{ color: '#F59E0B' }} />
                  <span style={{ color: 'var(--text-2)' }}>
                    No incidents yet — try triggering a demo from the Dashboard
                  </span>
                </div>
              )}
            </div>

            {/* Right: Animated demo */}
            <div className="animate-float">
              <DemoTerminal />
            </div>
          </div>
        </div>
      </section>

      {/* ══════════ STATS STRIP ══════════ */}
      <div style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            {[
              { label: 'Mean time to diagnose', value: '< 2 sec', icon: Zap, color: '#F59E0B' },
              { label: 'AI agents working 24/7', value: '3 Agents', icon: Brain, color: '#3B82F6' },
              { label: 'Historical incidents indexed', value: '5+ Cases', icon: Database, color: '#06B6D4' },
              { label: 'Changes without approval', value: '0', icon: Lock, color: '#22C55E' },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="flex flex-col items-center gap-2">
                <Icon className="w-5 h-5 mb-1" style={{ color }} />
                <p className="text-2xl font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>{value}</p>
                <p className="text-sm" style={{ color: 'var(--text-2)' }}>{label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ══════════ HOW IT WORKS ══════════ */}
      <section id="how-it-works" className="section px-6">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="text-center mb-16">
            <p
              className="text-sm font-semibold mb-3 uppercase tracking-widest"
              style={{ color: 'var(--blue)' }}
            >
              How it works
            </p>
            <h2
              className="text-4xl md:text-5xl font-bold mb-5"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.02em' }}
            >
              From alert to fix in minutes,{' '}
              <span style={{ color: 'var(--text-2)' }}>not hours</span>
            </h2>
            <p className="text-lg max-w-2xl mx-auto" style={{ color: 'var(--text-2)' }}>
              No manual investigation, no waiting for on-call engineers. The AI handles the whole process while you stay in control.
            </p>
          </div>

          {/* Steps */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {HOW_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div
                  key={idx}
                  className="card p-6 relative"
                  style={{ animationDelay: `${idx * 0.1}s` }}
                >
                  {/* Number */}
                  <div
                    className="text-xs font-bold font-mono mb-4"
                    style={{ color: 'var(--text-3)' }}
                  >
                    {step.num}
                  </div>

                  {/* Icon */}
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center mb-4"
                    style={{ background: `${step.color}18`, border: `1px solid ${step.color}30` }}
                  >
                    <Icon className="w-6 h-6" style={{ color: step.color }} />
                  </div>

                  <h3
                    className="text-lg font-semibold mb-2"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
                    {step.desc}
                  </p>

                  {/* Connector arrow (not on last) */}
                  {idx < HOW_STEPS.length - 1 && (
                    <div
                      className="absolute -right-3 top-1/2 -translate-y-1/2 hidden lg:flex items-center justify-center w-6 h-6 rounded-full z-10"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    >
                      <ArrowRight className="w-3 h-3" style={{ color: 'var(--text-3)' }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ══════════ FEATURES ══════════ */}
      <section
        className="section px-6"
        style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <p
              className="text-sm font-semibold mb-3 uppercase tracking-widest"
              style={{ color: 'var(--violet)' }}
            >
              Why CompanyOS
            </p>
            <h2
              className="text-4xl md:text-5xl font-bold mb-5"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.02em' }}
            >
              Everything you need to{' '}
              <br className="hidden md:block" />
              <span style={{ color: 'var(--text-2)' }}>sleep through outages</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map(({ icon: Icon, title, desc, color }, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl transition-all group cursor-default"
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  transition: 'border-color 0.2s, transform 0.2s',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLElement).style.borderColor = `${color}40`;
                  (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)';
                  (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
                }}
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                  style={{ background: `${color}15`, border: `1px solid ${color}25` }}
                >
                  <Icon className="w-5 h-5" style={{ color }} />
                </div>
                <h3
                  className="text-base font-semibold mb-2"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════ AGENTS ══════════ */}
      <section id="agents" className="section px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <p
              className="text-sm font-semibold mb-3 uppercase tracking-widest"
              style={{ color: '#22C55E' }}
            >
              Your AI team
            </p>
            <h2
              className="text-4xl md:text-5xl font-bold mb-5"
              style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.02em' }}
            >
              3 AI agents,{' '}
              <span style={{ color: 'var(--text-2)' }}>one shared goal</span>
            </h2>
            <p className="text-lg max-w-2xl mx-auto" style={{ color: 'var(--text-2)' }}>
              Each agent is a specialist. Together they can handle any infrastructure incident faster than any human team.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {AGENTS.map((agent, idx) => (
              <div
                key={idx}
                className="card p-7 flex flex-col gap-5"
              >
                {/* Header */}
                <div className="flex items-center gap-4">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-black"
                    style={{
                      background: agent.colorDim,
                      border: `1px solid ${agent.color}30`,
                      color: agent.color,
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {agent.initials}
                  </div>
                  <div>
                    <p
                      className="font-bold"
                      style={{ fontFamily: 'var(--font-display)', fontSize: 15 }}
                    >
                      {agent.name}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-2)' }}>{agent.role}</p>
                  </div>
                </div>

                {/* Description */}
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>
                  {agent.desc}
                </p>

                {/* Capabilities */}
                <div className="flex flex-col gap-2">
                  {agent.capabilities.map((cap, i) => (
                    <div key={i} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-4 h-4 flex-shrink-0 mt-0.5"
                        style={{ color: agent.color }}
                      />
                      <span className="text-sm" style={{ color: 'var(--text-2)' }}>{cap}</span>
                    </div>
                  ))}
                </div>

                {/* Status */}
                <div
                  className="mt-auto pt-5 flex items-center gap-2 text-xs font-mono"
                  style={{ borderTop: '1px solid var(--border)', color: agent.statusColor }}
                >
                  <span
                    className="dot animate-pulse-slow"
                    style={{ background: agent.statusColor, boxShadow: `0 0 6px ${agent.statusColor}`, flexShrink: 0 }}
                  />
                  {agent.status}
                </div>
              </div>
            ))}
          </div>

          {/* Link to agents page */}
          <div className="mt-8 text-center">
            <Link
              href="/agents"
              className="inline-flex items-center gap-2 text-sm font-medium transition-colors"
              style={{ color: 'var(--text-2)' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-2)')}
            >
              View detailed agent status <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════ CTA ══════════ */}
      <section
        className="section px-6"
        style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)' }}
      >
        <div className="max-w-3xl mx-auto text-center">
          <div
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-8"
            style={{ background: 'linear-gradient(135deg, #3B82F6, #8B5CF6)', boxShadow: '0 0 40px rgba(59,130,246,0.3)' }}
          >
            <Terminal className="w-8 h-8 text-white" />
          </div>
          <h2
            className="text-4xl md:text-5xl font-bold mb-5"
            style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.02em' }}
          >
            Ready to see it in action?
          </h2>
          <p
            className="text-lg mb-10"
            style={{ color: 'var(--text-2)' }}
          >
            Fire a simulated incident and watch the AI agents respond in real-time. No setup needed.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/dashboard" className="btn btn-primary btn-lg">
              Open Dashboard <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/agents" className="btn btn-secondary btn-lg">
              Meet the AI Agents
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════ FOOTER ══════════ */}
      <footer
        className="py-10 px-6"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center font-black text-white text-xs"
              style={{ background: 'linear-gradient(135deg, #3B82F6, #8B5CF6)' }}
            >
              Ω
            </div>
            <span
              className="font-bold"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--text-2)', fontSize: 14 }}
            >
              CompanyOS
            </span>
          </div>
          <p
            className="text-xs text-center"
            style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-3)' }}
          >
            Built with FastAPI · LangGraph · Qdrant · Google Gemini · Next.js
          </p>
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="text-sm" style={{ color: 'var(--text-3)' }}>Dashboard</Link>
            <Link href="/agents" className="text-sm" style={{ color: 'var(--text-3)' }}>Agents</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
