import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { fetchOrganizationRagDataset } from '../utils/taskService';
import { buildRagKnowledgeBase, runHybridRagQuery } from '../utils/hybridRagEngine';

const STARTER_PROMPTS = [
  'How many employees are working today?',
  'What tasks are employees working on right now?',
  'Which tasks were completed today and when?',
  'Who is absent or not checked in today?',
  'Show IT department attendance and tasks',
];

const FormattedRagText = ({ text }) => {
  const lines = text.split('\n');
  return (
    <div className="d-flex flex-column gap-1" style={{ fontSize: '13.5px', lineHeight: 1.6 }}>
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} style={{ height: '4px' }} />;
        const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
        return (
          <div key={i}>
            {parts.map((part, idx) => {
              if (part.startsWith('**') && part.endsWith('**')) {
                return <strong key={idx}>{part.slice(2, -2)}</strong>;
              }
              if (part.startsWith('*') && part.endsWith('*')) {
                return <em key={idx} className="text-theme-secondary">{part.slice(1, -1)}</em>;
              }
              return <span key={idx}>{part}</span>;
            })}
          </div>
        );
      })}
    </div>
  );
};

const AdminRagChat = ({ compact = false, onClose = null }) => {
  const { user } = useAuth();
  const [kb, setKb] = useState(null);
  const [loadingIndex, setLoadingIndex] = useState(true);
  const [tasksTableMissing, setTasksTableMissing] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! I am your **FARAI Hybrid RAG Assistant**. Ask me how many employees are working today, who checked in via Face ID, what tasks are in progress, or when tasks were completed.',
      metrics: null,
      citations: [],
      trace: null,
    },
  ]);
  const [expandedTraceId, setExpandedTraceId] = useState(null);
  const bottomRef = useRef(null);

  const applyDataset = (dataset) => {
    const built = buildRagKnowledgeBase(dataset);
    setKb(built);
    setTasksTableMissing(dataset.tasksTableMissing);
  };

  const loadKnowledgeBase = useCallback(async () => {
    setLoadingIndex(true);
    try {
      const dataset = await fetchOrganizationRagDataset(user);
      applyDataset(dataset);
    } catch (err) {
      console.error('RAG Index Error:', err);
    } finally {
      setLoadingIndex(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    fetchOrganizationRagDataset(user)
      .then((dataset) => {
        if (active) applyDataset(dataset);
      })
      .catch((err) => {
        console.error('RAG Index Error:', err);
      })
      .finally(() => {
        if (active) setLoadingIndex(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleAsk = (questionText) => {
    const query = (questionText ?? input).trim();
    if (!query || !kb) return;

    const userMsg = {
      id: `u-${crypto.randomUUID()}`,
      role: 'user',
      text: query,
    };

    const result = runHybridRagQuery(query, kb);

    const assistantMsg = {
      id: `a-${crypto.randomUUID()}`,
      role: 'assistant',
      text: result.answer,
      metrics: result.metrics,
      citations: result.citations,
      trace: result.trace,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    if (!questionText) setInput('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleAsk();
  };

  return (
    <div
      className="app-surface d-flex flex-column overflow-hidden"
      style={{
        height: compact ? '600px' : 'calc(100vh - 150px)',
        minHeight: compact ? '520px' : '560px',
        borderRadius: '22px',
      }}
    >
      {/* Header */}
      <div
        className="px-4 py-3 d-flex align-items-center justify-content-between gap-2"
        style={{
          background: 'linear-gradient(135deg, var(--brand-primary) 0%, var(--brand-primary-dark) 100%)',
          color: '#FAF6EE',
        }}
      >
        <div className="d-flex align-items-center gap-3">
          <div
            className="rounded-circle d-flex align-items-center justify-content-center"
            style={{ width: '38px', height: '38px', backgroundColor: 'rgba(255,255,255,0.16)' }}
          >
            <i className="bi bi-stars fs-5"></i>
          </div>
          <div>
            <div className="fw-bold d-flex align-items-center gap-2" style={{ fontSize: '15px' }}>
              <span>FARAI Workforce RAG</span>
              <span
                className="badge rounded-pill"
                style={{ fontSize: '10px', backgroundColor: 'rgba(94, 224, 158, 0.22)', color: '#A7F3D0' }}
              >
                Hybrid RAG
              </span>
            </div>
            <div style={{ fontSize: '11px', opacity: 0.85 }}>
              {loadingIndex
                ? 'Indexing employees, attendance & tasks...'
                : `${kb?.employees.length || 0} employees • ${kb?.attendance.length || 0} attendance logs • ${kb?.tasks.length || 0} tasks indexed`}
            </div>
          </div>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            onClick={loadKnowledgeBase}
            disabled={loadingIndex}
            title="Refresh live RAG index"
            className="btn btn-sm px-2 py-1 rounded-pill"
            style={{
              backgroundColor: 'rgba(255,255,255,0.15)',
              color: '#FAF6EE',
              border: '1px solid rgba(255,255,255,0.2)',
              fontSize: '12px',
            }}
          >
            <i className={`bi bi-arrow-clockwise ${loadingIndex ? 'spin' : ''}`}></i>
            {!compact && <span className="ms-1">Sync</span>}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close assistant"
              className="btn btn-sm rounded-circle"
              style={{
                width: '30px',
                height: '30px',
                backgroundColor: 'rgba(255,255,255,0.15)',
                color: '#FAF6EE',
                border: 'none',
              }}
            >
              <i className="bi bi-x-lg" style={{ fontSize: '12px' }}></i>
            </button>
          )}
        </div>
      </div>

      {/* Optional Setup Notice if Supabase employee_tasks table is not yet created */}
      {tasksTableMissing && (
        <div
          className="px-4 py-2 small d-flex align-items-center gap-2"
          style={{
            backgroundColor: 'var(--warning-soft)',
            color: 'var(--warning)',
            borderBottom: '1px solid var(--border-subtle)',
            fontSize: '12px',
          }}
        >
          <i className="bi bi-info-circle-fill"></i>
          <span>
            <code>employee_tasks</code> table not found in Supabase yet — using local fallback. Run the SQL in <code>README.md</code> to sync tasks across devices.
          </span>
        </div>
      )}

      {/* Starter Prompt Chips */}
      <div
        className="px-3 py-2 d-flex gap-2 overflow-auto flex-shrink-0"
        style={{
          backgroundColor: 'var(--bg-surface-soft)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        {STARTER_PROMPTS.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            disabled={loadingIndex || !kb}
            onClick={() => handleAsk(prompt)}
            className="btn btn-sm app-btn-soft flex-shrink-0 px-3 py-1"
            style={{ fontSize: '12px', borderRadius: '999px' }}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      <div className="flex-grow-1 overflow-auto p-3 p-md-4 d-flex flex-column gap-3">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`d-flex flex-column ${isUser ? 'align-items-end' : 'align-items-start'}`}
            >
              <div
                className="p-3 rounded-4"
                style={{
                  maxWidth: compact ? '92%' : '82%',
                  backgroundColor: isUser ? 'var(--brand-primary)' : 'var(--bg-surface-soft)',
                  color: isUser ? '#FAF6EE' : 'var(--text-primary)',
                  border: isUser ? 'none' : '1px solid var(--border-subtle)',
                }}
              >
                <FormattedRagText text={msg.text} />

                {/* Structured Metric Pills */}
                {msg.metrics && msg.metrics.length > 0 && (
                  <div className="d-flex flex-wrap gap-2 mt-3 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                    {msg.metrics.map((m, i) => (
                      <span
                        key={i}
                        className="badge rounded-pill px-2 py-1"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '11px',
                          fontWeight: 600,
                        }}
                      >
                        <span className="text-theme-muted me-1">{m.label}:</span>
                        <span className="text-brand">{m.value}</span>
                      </span>
                    ))}
                  </div>
                )}

                {/* Grounded Source Citations */}
                {msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                    <div className="text-theme-muted mb-2" style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.04em' }}>
                      RETRIEVED CONTEXT ({msg.citations.length})
                    </div>
                    <div className="d-flex flex-column gap-1">
                      {msg.citations.map((c) => (
                        <div
                          key={c.id}
                          className="px-2 py-1 rounded-3 d-flex align-items-center justify-content-between gap-2"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: '11.5px',
                          }}
                        >
                          <div className="text-truncate">
                            <i
                              className={`bi ${
                                c.type === 'task' ? 'bi-check2-square text-accent' : 'bi-person-badge text-brand'
                              } me-2`}
                            ></i>
                            <strong className="text-theme-primary">{c.title}</strong>
                            <span className="text-theme-muted ms-2">{c.subtitle}</span>
                          </div>
                          <span className="badge rounded-pill app-badge-brand flex-shrink-0" style={{ fontSize: '10px' }}>
                            {Math.round(c.relevance * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Expandable RAG Trace */}
                {msg.trace && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => setExpandedTraceId(expandedTraceId === msg.id ? null : msg.id)}
                      className="btn btn-link p-0 text-decoration-none text-theme-muted"
                      style={{ fontSize: '11px' }}
                    >
                      <i className={`bi ${expandedTraceId === msg.id ? 'bi-chevron-up' : 'bi-chevron-down'} me-1`}></i>
                      RAG Pipeline Trace ({msg.trace.latencyMs}ms)
                    </button>
                    {expandedTraceId === msg.id && (
                      <div
                        className="mt-2 p-2 rounded-3 small text-theme-secondary"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '11px',
                        }}
                      >
                        <div><strong>Architecture:</strong> {msg.trace.ragType}</div>
                        <div><strong>Detected Intent:</strong> {msg.trace.intent}</div>
                        <div><strong>Date Scope:</strong> {msg.trace.dateScope} • <strong>Dept:</strong> {msg.trace.departmentScope}</div>
                        <div><strong>Docs Indexed:</strong> {msg.trace.indexedDocuments} • <strong>BM25 Matches:</strong> {msg.trace.semanticMatches}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-3 d-flex align-items-center gap-2"
        style={{
          backgroundColor: 'var(--bg-surface-soft)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loadingIndex || !kb}
          placeholder="Ask about working employees, attendance, or tasks..."
          className="form-control app-input py-2 px-3"
        />
        <button
          type="submit"
          disabled={!input.trim() || loadingIndex || !kb}
          className="btn app-btn-primary px-3 py-2 d-inline-flex align-items-center gap-1"
        >
          <i className="bi bi-send-fill"></i>
          {!compact && <span>Ask</span>}
        </button>
      </form>
    </div>
  );
};

export default AdminRagChat;
