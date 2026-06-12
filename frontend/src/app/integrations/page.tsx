'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2, XCircle, Loader2,
  AlertTriangle, Send, ExternalLink, RefreshCw, Settings
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import NavBar from '../../components/NavBar';
import { fetchIntegrationStatus, testSlackIntegration, testJiraIntegration, testPrometheusIntegration, testDatadogIntegration, IntegrationStatus } from '../../utils/api';

// ─── Status Dot ───────────────────────────────────────────────────────────────
function StatusDot({ configured }: { configured: boolean }) {
  return (
    <span
      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
      style={{
        background: configured ? '#22C55E' : '#52525B',
        boxShadow: configured ? '0 0 8px #22C55E80' : 'none',
        animation: configured ? 'pulse-slow 2s ease-in-out infinite' : 'none',
      }}
    />
  );
}

// ─── Integration Card ─────────────────────────────────────────────────────────
function IntegrationCard({
  icon, name, description, configured, configKey, docUrl,
  features, accentColor, children,
}: {
  icon: string;
  name: string;
  description: string;
  configured: boolean;
  configKey: string;
  docUrl?: string;
  features: string[];
  accentColor: string;
  children?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="card p-6 flex flex-col gap-5"
      style={{
        borderColor: configured ? `${accentColor}30` : 'var(--border)',
        transition: 'border-color 0.3s',
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl"
            style={{ background: `${accentColor}12`, border: `1px solid ${accentColor}25` }}
          >
            {icon}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <p className="font-bold text-base" style={{ fontFamily: 'var(--font-display)' }}>{name}</p>
              <StatusDot configured={configured} />
            </div>
            <p className="text-xs mt-0.5" style={{ color: configured ? '#86EFAC' : 'var(--text-3)' }}>
              {configured ? 'Connected & Active' : 'Not configured'}
            </p>
          </div>
        </div>
        {docUrl && (
          <a
            href={docUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
            style={{ color: 'var(--text-3)' }}
            title="View docs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* Description */}
      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>{description}</p>

      {/* Features */}
      <div className="flex flex-col gap-2">
        {features.map((f, i) => (
          <div key={i} className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" style={{ color: configured ? accentColor : 'var(--text-3)' }} />
            <span className="text-xs" style={{ color: 'var(--text-2)' }}>{f}</span>
          </div>
        ))}
      </div>

      {/* Config hint */}
      {!configured && (
        <div className="rounded-xl p-3.5 text-xs" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' }}>
          <p className="font-semibold mb-1.5" style={{ color: 'var(--text-2)' }}>How to configure:</p>
          <p style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
            Add <code style={{ color: '#FDE68A' }}>{configKey}=your-value</code> to <code style={{ color: '#FDE68A' }}>backend/.env</code> and restart the server.
          </p>
        </div>
      )}

      {/* Action slot */}
      {children}
    </motion.div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function IntegrationsPage() {
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [slackTesting, setSlackTesting] = useState(false);
  const [slackResult, setSlackResult] = useState<{ status: string; message: string } | null>(null);
  const [jiraTesting, setJiraTesting] = useState(false);
  const [jiraResult, setJiraResult] = useState<{ status: string; message: string } | null>(null);
  const [prometheusTesting, setPrometheusTesting] = useState(false);
  const [prometheusResult, setPrometheusResult] = useState<{ status: string; message: string } | null>(null);
  const [datadogTesting, setDatadogTesting] = useState(false);
  const [datadogResult, setDatadogResult] = useState<{ status: string; message: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadStatus = useCallback(async () => {
    try {
      const s = await fetchIntegrationStatus();
      setStatus(s);
    } catch { /* offline */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleSlackTest = async () => {
    setSlackTesting(true);
    setSlackResult(null);
    try {
      const result = await testSlackIntegration('👋 CompanyOS integration test — incidents will appear here!');
      setSlackResult(result);
      if (result.status === 'success') {
        showToast('✅ Test message sent to Slack!');
      }
    } catch {
      setSlackResult({ status: 'error', message: 'Failed to reach backend.' });
    } finally {
      setSlackTesting(false);
    }
  };

  const handleJiraTest = async () => {
    setJiraTesting(true);
    setJiraResult(null);
    try {
      const result = await testJiraIntegration();
      setJiraResult(result);
      if (result.status === 'success') {
        showToast('✅ Jira integration active!');
      }
    } catch {
      setJiraResult({ status: 'error', message: 'Failed to reach backend.' });
    } finally {
      setJiraTesting(false);
    }
  };

  const handlePrometheusTest = async () => {
    setPrometheusTesting(true);
    setPrometheusResult(null);
    try {
      const result = await testPrometheusIntegration();
      setPrometheusResult(result);
      if (result.status === 'success') {
        showToast('✅ Prometheus integration active!');
      }
    } catch {
      setPrometheusResult({ status: 'error', message: 'Failed to reach backend.' });
    } finally {
      setPrometheusTesting(false);
    }
  };

  const handleDatadogTest = async () => {
    setDatadogTesting(true);
    setDatadogResult(null);
    try {
      const result = await testDatadogIntegration();
      setDatadogResult(result);
      if (result.status === 'success') {
        showToast('✅ Datadog integration active!');
      }
    } catch {
      setDatadogResult({ status: 'error', message: 'Failed to reach backend.' });
    } finally {
      setDatadogTesting(false);
    }
  };

  const configuredCount = status
    ? [
        status.slack.configured,
        status.github.configured,
        status.pagerduty.configured,
        status.jira?.configured,
        status.prometheus?.configured,
        status.datadog?.configured
      ].filter(Boolean).length
    : 0;

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', color: 'var(--text)', fontFamily: 'var(--font-body)' }}>
      <NavBar />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -40, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: -40, x: '-50%' }}
            className="fixed top-20 left-1/2 z-50 px-5 py-3 rounded-xl text-sm font-medium flex items-center gap-2"
            style={{ background: 'var(--green-dim)', border: '1px solid rgba(34,197,94,0.3)', color: '#86EFAC', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}
          >
            <CheckCircle2 className="w-4 h-4" style={{ color: '#22C55E' }} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto px-6 py-10">

        {/* ── Page Header ── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.25)' }}
            >
              <Settings className="w-5 h-5" style={{ color: '#22C55E' }} />
            </div>
            <div>
              <h1 className="text-3xl font-bold leading-none" style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.01em' }}>
                Integrations
              </h1>
              <p className="text-sm mt-0.5" style={{ color: 'var(--text-2)' }}>
                Connect CompanyOS to your existing tools and workflows.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!loading && (
              <div
                className="px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2"
                style={{
                  background: configuredCount > 0 ? 'rgba(34,197,94,0.08)' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${configuredCount > 0 ? 'rgba(34,197,94,0.25)' : 'var(--border)'}`,
                  color: configuredCount > 0 ? '#86EFAC' : 'var(--text-2)',
                }}
              >
                <StatusDot configured={configuredCount > 0} />
                {configuredCount}/6 connected
              </div>
            )}
            <button onClick={loadStatus} className="btn btn-ghost btn-sm" style={{ color: 'var(--text-3)' }}>
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── Connection Status Banner ── */}
        {!loading && configuredCount === 0 && (
          <div
            className="mb-8 p-5 rounded-2xl flex items-start gap-4"
            style={{ background: 'rgba(245,158,11,0.07)', border: '1px solid rgba(245,158,11,0.2)' }}
          >
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: '#F59E0B' }} />
            <div>
              <p className="font-semibold mb-1" style={{ color: '#FDE68A', fontFamily: 'var(--font-display)' }}>
                No integrations configured yet
              </p>
              <p className="text-sm" style={{ color: 'var(--text-2)' }}>
                CompanyOS works great out of the box. Integrations are optional but make it dramatically more powerful —
                Slack keeps your team notified, GitHub enriches incident context, and PagerDuty syncs on-call schedules.
              </p>
            </div>
          </div>
        )}

        {/* ── Integration Cards Grid ── */}
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-6 h-6 animate-spin-icon" style={{ color: '#3B82F6' }} />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Slack */}
            <IntegrationCard
              icon="💬"
              name="Slack"
              description="Get rich incident notifications delivered directly to your Slack channels. CompanyOS posts when incidents are triggered, when AI finishes diagnosis, and when fixes are approved or rejected."
              configured={status?.slack.configured ?? false}
              configKey="SLACK_WEBHOOK_URL"
              docUrl="https://api.slack.com/messaging/webhooks"
              accentColor="#22C55E"
              features={[
                'Incident triggered notifications',
                'AI diagnosis complete alerts',
                'Approval / rejection updates',
                'Rich formatted messages with context',
              ]}
            >
              {status?.slack.configured && (
                <div className="flex flex-col gap-3">
                  <button
                    onClick={handleSlackTest}
                    disabled={slackTesting}
                    className="btn gap-2"
                    style={{ background: '#22C55E', color: '#fff', fontWeight: 600, borderRadius: 10 }}
                  >
                    {slackTesting ? (
                      <><Loader2 className="w-4 h-4 animate-spin-icon" /> Sending…</>
                    ) : (
                      <><Send className="w-4 h-4" /> Send Test Message</>
                    )}
                  </button>
                  {slackResult && (
                    <div
                      className="flex items-center gap-2 text-xs p-3 rounded-xl"
                      style={{
                        background: slackResult.status === 'success' ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)',
                        border: `1px solid ${slackResult.status === 'success' ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
                        color: slackResult.status === 'success' ? '#86EFAC' : '#FCA5A5',
                      }}
                    >
                      {slackResult.status === 'success' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      {slackResult.message}
                    </div>
                  )}
                </div>
              )}
            </IntegrationCard>

            {/* GitHub */}
            <IntegrationCard
              icon="🐙"
              name="GitHub"
              description="Automatically search for related GitHub issues when an incident fires. The AI Enrichment Agent pulls open issues matching the affected service, giving the Synthesis Agent richer context for diagnosis."
              configured={status?.github.configured ?? false}
              configKey="GITHUB_TOKEN"
              docUrl="https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens"
              accentColor="#8B5CF6"
              features={[
                'Search open issues on every incident',
                'Enriches AI context before synthesis',
                'Finds related PRs and bug reports',
                'Works with any GitHub org or repo',
              ]}
            >
              {status?.github.configured && (
                <div
                  className="flex items-center gap-2 px-4 py-3 rounded-xl text-xs"
                  style={{ background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.2)', color: '#C4B5FD' }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#8B5CF6' }} />
                  GitHub token configured — Enrichment Agent active
                  {status?.github.org && ` · Org: ${status.github.org}`}
                </div>
              )}
            </IntegrationCard>

            {/* PagerDuty */}
            <IntegrationCard
              icon="📟"
              name="PagerDuty"
              description="Sync CompanyOS incidents with PagerDuty's on-call management system. Route critical incidents to on-call engineers automatically and track resolution status across both platforms."
              configured={status?.pagerduty.configured ?? false}
              configKey="PAGERDUTY_KEY"
              docUrl="https://support.pagerduty.com/docs/api-access-keys"
              accentColor="#06B6D4"
              features={[
                'Create PagerDuty incidents automatically',
                'Route to on-call engineers',
                'Sync resolution status bidirectionally',
                'Reduce alert fatigue with smart deduplication',
              ]}
            >
              {status?.pagerduty.configured && (
                <div
                  className="flex items-center gap-2 px-4 py-3 rounded-xl text-xs"
                  style={{ background: 'rgba(6,182,212,0.08)', border: '1px solid rgba(6,182,212,0.2)', color: '#67E8F9' }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#06B6D4' }} />
                  PagerDuty API key configured — Ready to escalate incidents
                </div>
              )}
            </IntegrationCard>

            {/* Jira */}
            <IntegrationCard
              icon="🎫"
              name="Jira"
              description="Link alerts to Jira Service Management. The Research and Enrichment Agents search JQL query results for active/recent tickets relating to the affected service, providing immediate assignee and priority metadata."
              configured={status?.jira?.configured ?? false}
              configKey="JIRA_API_TOKEN"
              docUrl="https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/"
              accentColor="#0052CC"
              features={[
                'Search issues and service requests via JQL',
                'Retrieve assignee, priority, and status logs',
                'Identify active duplicates across platforms',
                'Accelerate cross-functional communication',
              ]}
            >
              {status?.jira?.configured && (
                <div className="flex flex-col gap-3">
                  <button
                    onClick={handleJiraTest}
                    disabled={jiraTesting}
                    className="btn gap-2"
                    style={{ background: '#0052CC', color: '#fff', fontWeight: 600, borderRadius: 10 }}
                  >
                    {jiraTesting ? (
                      <><Loader2 className="w-4 h-4 animate-spin-icon" /> Testing…</>
                    ) : (
                      <><Send className="w-4 h-4" /> Test Connection</>
                    )}
                  </button>
                  {jiraResult && (
                    <div
                      className="flex items-center gap-2 text-xs p-3 rounded-xl"
                      style={{
                        background: jiraResult.status === 'success' ? 'rgba(0,82,204,0.08)' : 'rgba(239,68,68,0.08)',
                        border: `1px solid ${jiraResult.status === 'success' ? 'rgba(0,82,204,0.2)' : 'rgba(239,68,68,0.2)'}`,
                        color: jiraResult.status === 'success' ? '#93C5FD' : '#FCA5A5',
                      }}
                    >
                      {jiraResult.status === 'success' ? <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#0052CC' }} /> : <XCircle className="w-3.5 h-3.5" />}
                      {jiraResult.message}
                    </div>
                  )}
                </div>
              )}
            </IntegrationCard>

            {/* Prometheus */}
            <IntegrationCard
              icon="🔥"
              name="Prometheus"
              description="Pull real-time performance telemetry. When a warning triggers, the connector queries CPU, memory usage, and HTTP request metrics to help isolate resource spikes and identify the root cause."
              configured={status?.prometheus?.configured ?? false}
              configKey="PROMETHEUS_URL"
              docUrl="https://prometheus.io/docs/prometheus/latest/querying/api/"
              accentColor="#E6522C"
              features={[
                'Instant performance telemetry snapshots',
                'Resource utilisation (CPU/Memory) checks',
                'HTTP request logs rate querying',
                '100% Free, open-source setup',
              ]}
            >
              {status?.prometheus?.configured && (
                <div className="flex flex-col gap-3">
                  <button
                    onClick={handlePrometheusTest}
                    disabled={prometheusTesting}
                    className="btn gap-2"
                    style={{ background: '#E6522C', color: '#fff', fontWeight: 600, borderRadius: 10 }}
                  >
                    {prometheusTesting ? (
                      <><Loader2 className="w-4 h-4 animate-spin-icon" /> Testing…</>
                    ) : (
                      <><Send className="w-4 h-4" /> Test Connection</>
                    )}
                  </button>
                  {prometheusResult && (
                    <div
                      className="flex items-center gap-2 text-xs p-3 rounded-xl"
                      style={{
                        background: prometheusResult.status === 'success' ? 'rgba(230,82,44,0.08)' : 'rgba(239,68,68,0.08)',
                        border: `1px solid ${prometheusResult.status === 'success' ? 'rgba(230,82,44,0.2)' : 'rgba(239,68,68,0.2)'}`,
                        color: prometheusResult.status === 'success' ? '#FDBA74' : '#FCA5A5',
                      }}
                    >
                      {prometheusResult.status === 'success' ? <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#E6522C' }} /> : <XCircle className="w-3.5 h-3.5" />}
                      {prometheusResult.message}
                    </div>
                  )}
                </div>
              )}
            </IntegrationCard>

            {/* Datadog */}
            <IntegrationCard
              icon="📊"
              name="Datadog"
              description="Pull enterprise metric graphs and alert logs. Integrate dashboards and telemetry tags directly into the AI triage flow to check service performance spikes instantly."
              configured={status?.datadog?.configured ?? false}
              configKey="DATADOG_API_KEY"
              docUrl="https://docs.datadoghq.com/api/latest/"
              accentColor="#632CA6"
              features={[
                'Outbound REST API metric snapshots',
                'Retrieve active metric graph streams',
                'Correlate system performance metrics',
                'Dashboard metric snapshots embedding',
              ]}
            >
              {status?.datadog?.configured && (
                <div className="flex flex-col gap-3">
                  <button
                    onClick={handleDatadogTest}
                    disabled={datadogTesting}
                    className="btn gap-2"
                    style={{ background: '#632CA6', color: '#fff', fontWeight: 600, borderRadius: 10 }}
                  >
                    {datadogTesting ? (
                      <><Loader2 className="w-4 h-4 animate-spin-icon" /> Testing…</>
                    ) : (
                      <><Send className="w-4 h-4" /> Test Connection</>
                    )}
                  </button>
                  {datadogResult && (
                    <div
                      className="flex items-center gap-2 text-xs p-3 rounded-xl"
                      style={{
                        background: datadogResult.status === 'success' ? 'rgba(99,44,166,0.08)' : 'rgba(239,68,68,0.08)',
                        border: `1px solid ${datadogResult.status === 'success' ? 'rgba(99,44,166,0.2)' : 'rgba(239,68,68,0.2)'}`,
                        color: datadogResult.status === 'success' ? '#C084FC' : '#FCA5A5',
                      }}
                    >
                      {datadogResult.status === 'success' ? <CheckCircle2 className="w-3.5 h-3.5" style={{ color: '#632CA6' }} /> : <XCircle className="w-3.5 h-3.5" />}
                      {datadogResult.message}
                    </div>
                  )}
                </div>
              )}
            </IntegrationCard>

          </div>
        )}

        {/* ── Coming Soon Section ── */}
        <div className="mt-10">
          <p className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
            Coming soon
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { icon: '🔍', name: 'Elasticsearch', desc: 'Log search during incidents' },
              { icon: '☸️', name: 'Kubernetes', desc: 'Direct pod operations' },
              { icon: '🌩️', name: 'AWS CloudWatch', desc: 'Cloud metric enrichment' },
            ].map(item => (
              <div
                key={item.name}
                className="p-4 rounded-2xl flex items-center gap-3 opacity-50"
                style={{ border: '1px dashed var(--border)', background: 'rgba(255,255,255,0.01)' }}
              >
                <span className="text-2xl">{item.icon}</span>
                <div>
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-2)' }}>{item.name}</p>
                  <p className="text-[10px]" style={{ color: 'var(--text-3)' }}>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
