'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Brain, Upload, Globe, FileText, Trash2, CheckCircle2, AlertTriangle,
  Loader2, Plus, BookOpen, Layers, Database, RotateCw, ExternalLink,
  ChevronRight, File, Link2, Type
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import NavBar from '../../components/NavBar';
import {
  fetchBrainDocuments, ingestBrainText, ingestBrainUrl, ingestBrainFile,
  deleteBrainDocument, BrainDocument, BrainStats, getSourceTypeIcon
} from '../../utils/api';

// ─── Source type config ───────────────────────────────────────────────────────
const SOURCE_TYPES = [
  { value: 'runbook',       label: 'Runbook' },
  { value: 'postmortem',    label: 'Post-Mortem' },
  { value: 'sop',           label: 'SOP' },
  { value: 'documentation', label: 'Documentation' },
  { value: 'architecture',  label: 'Architecture Note' },
  { value: 'manual',        label: 'Manual Entry' },
];

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ msg, type }: { msg: string; type: 'success' | 'error' | 'loading' }) {
  const colors = {
    success: { bg: 'var(--green-dim)', border: 'rgba(34,197,94,0.3)', text: '#86EFAC', icon: <CheckCircle2 className="w-4 h-4" style={{ color: '#22C55E' }} /> },
    error: { bg: 'var(--red-dim)', border: 'rgba(239,68,68,0.3)', text: '#FCA5A5', icon: <AlertTriangle className="w-4 h-4" style={{ color: '#EF4444' }} /> },
    loading: { bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.3)', text: '#93C5FD', icon: <Loader2 className="w-4 h-4 animate-spin-icon" style={{ color: '#3B82F6' }} /> },
  };
  const c = colors[type];
  return (
    <motion.div
      initial={{ opacity: 0, y: -40, x: '-50%' }}
      animate={{ opacity: 1, y: 0, x: '-50%' }}
      exit={{ opacity: 0, y: -40, x: '-50%' }}
      className="fixed top-20 left-1/2 z-50 px-5 py-3 rounded-xl text-sm font-medium flex items-center gap-2.5 max-w-md"
      style={{ background: c.bg, border: `1px solid ${c.border}`, color: c.text, boxShadow: '0 8px 32px rgba(0,0,0,0.4)', pointerEvents: 'none' }}
    >
      {c.icon}
      <span style={{ color: c.text }}>{msg}</span>
    </motion.div>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, color, sub }: {
  icon: any; label: string; value: string | number; color: string; sub?: string;
}) {
  return (
    <div className="card p-5 flex items-center gap-4" style={{ position: 'relative', overflow: 'hidden' }}>
      <div style={{
        position: 'absolute', top: -30, right: -30, width: 100, height: 100, borderRadius: '50%',
        background: `radial-gradient(circle, ${color}15 0%, transparent 70%)`, pointerEvents: 'none',
      }} />
      <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${color}15`, border: `1px solid ${color}25` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <div>
        <p className="text-2xl font-bold leading-none mb-0.5" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>{value}</p>
        <p className="text-xs font-medium" style={{ color: 'var(--text-2)' }}>{label}</p>
        {sub && <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-3)' }}>{sub}</p>}
      </div>
    </div>
  );
}

// ─── Document Card ────────────────────────────────────────────────────────────
function DocCard({ doc, onDelete }: { doc: BrainDocument; onDelete: (id: string) => void }) {
  const [deleting, setDeleting] = useState(false);
  const icon = getSourceTypeIcon(doc.source_type);

  const typeColors: Record<string, string> = {
    url: '#06B6D4', pdf: '#EF4444', markdown: '#8B5CF6', runbook: '#22C55E',
    postmortem: '#F59E0B', sop: '#3B82F6', documentation: '#8B5CF6',
    manual: '#6B7280', text: '#6B7280', file: '#F59E0B',
  };
  const color = typeColors[doc.source_type] ?? '#3B82F6';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="card p-5 flex flex-col gap-3"
      style={{ transition: 'border-color 0.2s' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0"
            style={{ background: `${color}15`, border: `1px solid ${color}25` }}
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-sm truncate" style={{ color: 'var(--text)' }}>{doc.title}</p>
            <div className="flex items-center gap-2 mt-1">
              <span
                className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider"
                style={{ background: `${color}15`, color, border: `1px solid ${color}25` }}
              >
                {doc.source_type}
              </span>
              <span className="text-[10px]" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>
                {doc.total_chunks} chunk{doc.total_chunks !== 1 ? 's' : ''}
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={async () => {
            setDeleting(true);
            await onDelete(doc.doc_id);
            setDeleting(false);
          }}
          disabled={deleting}
          className="btn btn-ghost btn-sm flex-shrink-0"
          style={{ color: 'var(--text-3)' }}
          title="Remove from Brain"
        >
          {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin-icon" /> : <Trash2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {doc.preview && (
        <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--text-2)' }}>
          {doc.preview}
        </p>
      )}

      {doc.source_url && (
        <a
          href={doc.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-[10px] font-mono truncate"
          style={{ color: '#3B82F6' }}
        >
          <ExternalLink className="w-3 h-3 flex-shrink-0" />
          {doc.source_url.replace(/^https?:\/\//, '')}
        </a>
      )}
    </motion.div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function BrainPage() {
  const [tab, setTab] = useState<'text' | 'url' | 'file'>('text');
  const [documents, setDocuments] = useState<BrainDocument[]>([]);
  const [stats, setStats] = useState<BrainStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'loading' } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Text tab state
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [textSourceType, setTextSourceType] = useState('runbook');
  const [textSourceUrl, setTextSourceUrl] = useState('');
  const [textLoading, setTextLoading] = useState(false);

  // URL tab state
  const [urlInput, setUrlInput] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [urlLoading, setUrlLoading] = useState(false);

  // File tab state
  const [dragOver, setDragOver] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' | 'loading') => {
    setToast({ msg, type });
    if (type !== 'loading') {
      setTimeout(() => setToast(null), 4000);
    }
  };

  const loadDocuments = useCallback(async () => {
    try {
      const data = await fetchBrainDocuments();
      setDocuments(data.documents);
      setStats(data.stats);
    } catch { /* non-critical */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleTextIngest = async () => {
    if (!textTitle.trim() || !textContent.trim()) return;
    setTextLoading(true);
    showToast('Chunking and embedding your document…', 'loading');
    try {
      const result = await ingestBrainText({
        title: textTitle, content: textContent,
        source_type: textSourceType, source_url: textSourceUrl,
      });
      showToast(result.message, 'success');
      setTextTitle(''); setTextContent(''); setTextSourceUrl('');
      await loadDocuments();
    } catch (e: any) {
      showToast(e.message || 'Ingestion failed.', 'error');
    } finally {
      setTextLoading(false);
    }
  };

  const handleUrlIngest = async () => {
    if (!urlInput.trim()) return;
    setUrlLoading(true);
    showToast('Crawling URL and extracting content…', 'loading');
    try {
      const result = await ingestBrainUrl({ url: urlInput, title: urlTitle });
      showToast(result.message, 'success');
      setUrlInput(''); setUrlTitle('');
      await loadDocuments();
    } catch (e: any) {
      showToast(e.message || 'URL ingestion failed.', 'error');
    } finally {
      setUrlLoading(false);
    }
  };

  const handleFileIngest = async (file: File) => {
    setFileLoading(true);
    showToast(`Processing ${file.name}…`, 'loading');
    try {
      const result = await ingestBrainFile(file);
      showToast(result.message, 'success');
      setSelectedFile(null);
      await loadDocuments();
    } catch (e: any) {
      showToast(e.message || 'File ingestion failed.', 'error');
    } finally {
      setFileLoading(false);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await deleteBrainDocument(docId);
      showToast('Document removed from Knowledge Brain.', 'success');
      await loadDocuments();
    } catch {
      showToast('Failed to delete document.', 'error');
    }
  };

  const TABS = [
    { id: 'text' as const, label: 'Text / Runbook', icon: Type, color: '#8B5CF6' },
    { id: 'url' as const, label: 'URL Crawler', icon: Globe, color: '#06B6D4' },
    { id: 'file' as const, label: 'File Upload', icon: Upload, color: '#22C55E' },
  ];

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', color: 'var(--text)', fontFamily: 'var(--font-body)' }}>
      <NavBar />

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast msg={toast.msg} type={toast.type} />}
      </AnimatePresence>

      <div className="max-w-7xl mx-auto px-6 py-10">

        {/* ── Page Header ── */}
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)' }}
            >
              <Brain className="w-5 h-5" style={{ color: '#8B5CF6' }} />
            </div>
            <div>
              <h1 className="text-3xl font-bold leading-none" style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.01em' }}>
                Knowledge Brain
              </h1>
              <p className="text-sm mt-0.5" style={{ color: 'var(--text-2)' }}>
                Feed the AI runbooks, docs, post-mortems, and URLs — it learns and uses them when diagnosing incidents.
              </p>
            </div>
          </div>
        </div>

        {/* ── Stats ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          <StatCard icon={BookOpen} label="Documents indexed" value={stats?.total_documents ?? 0} color="#8B5CF6" sub="unique sources" />
          <StatCard icon={Layers} label="Vector chunks" value={stats?.total_chunks ?? 0} color="#06B6D4" sub="embedded text segments" />
          <StatCard icon={Database} label="Past incidents" value={stats?.incident_vectors ?? 0} color="#3B82F6" sub="in incidents collection" />
          <StatCard icon={CheckCircle2} label="Collections active" value={stats?.collections_active ?? 2} color="#22C55E" sub="Qdrant collections" />
        </div>

        {/* ── Main Grid ── */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* ── Ingestion Panel (3/5) ── */}
          <div className="lg:col-span-3">
            <div className="card overflow-hidden">
              {/* Tab Header */}
              <div className="px-6 pt-6 pb-0">
                <div className="flex items-center gap-2 mb-5">
                  <Plus className="w-4 h-4" style={{ color: '#8B5CF6' }} />
                  <h2 className="text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>
                    Add Knowledge
                  </h2>
                </div>

                <div className="flex gap-1 p-1 rounded-xl mb-0" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  {TABS.map(t => (
                    <button
                      key={t.id}
                      onClick={() => setTab(t.id)}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold transition-all"
                      style={{
                        background: tab === t.id ? `${t.color}18` : 'transparent',
                        color: tab === t.id ? t.color : 'var(--text-2)',
                        border: tab === t.id ? `1px solid ${t.color}30` : '1px solid transparent',
                      }}
                    >
                      <t.icon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Tab Content */}
              <div className="p-6">
                <AnimatePresence mode="wait">

                  {/* ── Text Tab ── */}
                  {tab === 'text' && (
                    <motion.div key="text" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex flex-col gap-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-2)' }}>Title *</label>
                        <input
                          type="text"
                          value={textTitle}
                          onChange={e => setTextTitle(e.target.value)}
                          placeholder="e.g. Redis Memory Exhaustion Runbook"
                          className="w-full px-4 py-3 rounded-xl text-sm"
                          style={{
                            background: 'var(--surface-2)', border: '1px solid var(--border)',
                            color: 'var(--text)', outline: 'none',
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-2)' }}>Source Type</label>
                          <select
                            value={textSourceType}
                            onChange={e => setTextSourceType(e.target.value)}
                            className="w-full px-4 py-3 rounded-xl text-sm"
                            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)', outline: 'none' }}
                          >
                            {SOURCE_TYPES.map(s => (
                              <option key={s.value} value={s.value}>{s.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-2)' }}>Source URL (optional)</label>
                          <input
                            type="url"
                            value={textSourceUrl}
                            onChange={e => setTextSourceUrl(e.target.value)}
                            placeholder="https://..."
                            className="w-full px-4 py-3 rounded-xl text-sm"
                            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)', outline: 'none' }}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-2)' }}>Content *</label>
                        <textarea
                          value={textContent}
                          onChange={e => setTextContent(e.target.value)}
                          placeholder="Paste your runbook, post-mortem, SOP, or any documentation here…"
                          rows={8}
                          className="w-full px-4 py-3 rounded-xl text-sm resize-none"
                          style={{
                            background: 'var(--surface-2)', border: '1px solid var(--border)',
                            color: 'var(--text)', outline: 'none', fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.6,
                          }}
                        />
                        <p className="text-[10px] mt-1" style={{ color: 'var(--text-3)' }}>
                          {textContent.length} characters · ~{Math.ceil(textContent.length / 800)} chunk(s)
                        </p>
                      </div>

                      <button
                        onClick={handleTextIngest}
                        disabled={textLoading || !textTitle.trim() || !textContent.trim()}
                        className="btn btn-primary gap-2"
                        style={{ opacity: (!textTitle.trim() || !textContent.trim()) ? 0.5 : 1 }}
                      >
                        {textLoading ? (
                          <><Loader2 className="w-4 h-4 animate-spin-icon" /> Embedding…</>
                        ) : (
                          <><Brain className="w-4 h-4" /> Add to Knowledge Brain</>
                        )}
                      </button>
                    </motion.div>
                  )}

                  {/* ── URL Tab ── */}
                  {tab === 'url' && (
                    <motion.div key="url" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex flex-col gap-4">
                      <div
                        className="p-4 rounded-xl text-sm"
                        style={{ background: 'rgba(6,182,212,0.07)', border: '1px solid rgba(6,182,212,0.2)', color: '#67E8F9' }}
                      >
                        <div className="flex items-start gap-2">
                          <Globe className="w-4 h-4 flex-shrink-0 mt-0.5" />
                          <div>
                            <p className="font-semibold mb-0.5">URL Crawler</p>
                            <p className="text-xs" style={{ color: 'var(--text-2)' }}>
                              Paste any public URL — CompanyOS will fetch the page, strip navigation/ads, extract the main text content, and embed it into the brain. Works best with documentation and blog posts.
                            </p>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-2)' }}>URL to crawl *</label>
                        <div className="flex items-center gap-2 px-4 py-3 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                          <Link2 className="w-4 h-4 flex-shrink-0" style={{ color: '#06B6D4' }} />
                          <input
                            type="url"
                            value={urlInput}
                            onChange={e => setUrlInput(e.target.value)}
                            placeholder="https://docs.example.com/runbook"
                            className="flex-1 text-sm bg-transparent"
                            style={{ color: 'var(--text)', outline: 'none', border: 'none' }}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-2)' }}>Custom title (optional)</label>
                        <input
                          type="text"
                          value={urlTitle}
                          onChange={e => setUrlTitle(e.target.value)}
                          placeholder="Leave blank to use page title"
                          className="w-full px-4 py-3 rounded-xl text-sm"
                          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)', outline: 'none' }}
                        />
                      </div>

                      <button
                        onClick={handleUrlIngest}
                        disabled={urlLoading || !urlInput.trim()}
                        className="btn btn-primary gap-2"
                        style={{ background: 'linear-gradient(135deg, #0891B2, #06B6D4)', opacity: !urlInput.trim() ? 0.5 : 1 }}
                      >
                        {urlLoading ? (
                          <><Loader2 className="w-4 h-4 animate-spin-icon" /> Crawling…</>
                        ) : (
                          <><Globe className="w-4 h-4" /> Crawl & Ingest</>
                        )}
                      </button>
                    </motion.div>
                  )}

                  {/* ── File Tab ── */}
                  {tab === 'file' && (
                    <motion.div key="file" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="flex flex-col gap-4">
                      {/* Drop zone */}
                      <div
                        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={e => {
                          e.preventDefault();
                          setDragOver(false);
                          const f = e.dataTransfer.files[0];
                          if (f) setSelectedFile(f);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-2xl p-10 text-center cursor-pointer transition-all"
                        style={{
                          border: `2px dashed ${dragOver ? '#22C55E' : 'var(--border)'}`,
                          background: dragOver ? 'rgba(34,197,94,0.05)' : 'var(--surface-2)',
                          transition: 'all 0.2s',
                        }}
                      >
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".pdf,.md,.txt"
                          style={{ display: 'none' }}
                          onChange={e => { const f = e.target.files?.[0]; if (f) setSelectedFile(f); }}
                        />
                        {selectedFile ? (
                          <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.3)' }}>
                              <File className="w-6 h-6" style={{ color: '#22C55E' }} />
                            </div>
                            <div>
                              <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{selectedFile.name}</p>
                              <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                                {(selectedFile.size / 1024).toFixed(1)} KB · Click to change
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.2)' }}>
                              <Upload className="w-6 h-6" style={{ color: '#22C55E' }} />
                            </div>
                            <div>
                              <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>Drop your file here or click to browse</p>
                              <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>Supports PDF, Markdown (.md), and plain text (.txt) · Max 10MB</p>
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => selectedFile && handleFileIngest(selectedFile)}
                        disabled={fileLoading || !selectedFile}
                        className="btn btn-primary gap-2"
                        style={{ background: 'linear-gradient(135deg, #16A34A, #22C55E)', opacity: !selectedFile ? 0.5 : 1 }}
                      >
                        {fileLoading ? (
                          <><Loader2 className="w-4 h-4 animate-spin-icon" /> Processing…</>
                        ) : (
                          <><FileText className="w-4 h-4" /> Upload & Embed</>
                        )}
                      </button>
                    </motion.div>
                  )}

                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* ── Document Library (2/5) ── */}
          <div className="lg:col-span-2">
            <div className="card overflow-hidden h-full flex flex-col">
              <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4" style={{ color: '#8B5CF6' }} />
                  <h2 className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)' }}>Document Library</h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="badge badge-blue" style={{ fontSize: 10 }}>{documents.length} docs</span>
                  <button onClick={loadDocuments} className="btn btn-ghost btn-sm" style={{ color: 'var(--text-3)' }}>
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4" style={{ maxHeight: '600px' }}>
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-6 h-6 animate-spin-icon" style={{ color: '#8B5CF6' }} />
                  </div>
                ) : documents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center gap-4">
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                      <Brain className="w-7 h-7" style={{ color: 'var(--text-3)' }} />
                    </div>
                    <div>
                      <p className="font-semibold text-sm mb-1" style={{ fontFamily: 'var(--font-display)' }}>Brain is empty</p>
                      <p className="text-xs" style={{ color: 'var(--text-2)' }}>
                        Add your first runbook, URL, or document to start training the AI.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <AnimatePresence>
                      {documents.map(doc => (
                        <DocCard key={doc.doc_id} doc={doc} onDelete={handleDelete} />
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── How It Works ── */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              step: '01', icon: '📥', title: 'Ingest any knowledge',
              desc: 'Add runbooks, post-mortems, architecture docs, URLs, or PDFs. The AI chunks and embeds them into a searchable vector space.',
              color: '#8B5CF6',
            },
            {
              step: '02', icon: '🔍', title: 'Searched on every incident',
              desc: 'When an incident fires, the Research Agent searches both your knowledge documents AND historical incidents to find the most relevant context.',
              color: '#06B6D4',
            },
            {
              step: '03', icon: '🧠', title: 'Smarter diagnoses',
              desc: 'The richer your Knowledge Brain, the more accurate the AI\'s root cause analysis and remediation plans become — it learns from your team\'s expertise.',
              color: '#22C55E',
            },
          ].map(item => (
            <div key={item.step} className="card p-6">
              <div className="text-xs font-bold mb-3" style={{ color: 'var(--text-3)', fontFamily: 'var(--font-mono)' }}>{item.step}</div>
              <div className="text-2xl mb-3">{item.icon}</div>
              <h3 className="font-bold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}>{item.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-2)' }}>{item.desc}</p>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
