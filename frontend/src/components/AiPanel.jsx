import { Fragment, useEffect, useRef, useState } from 'react';
import { CircleNotch, Cpu, TextAlignLeft, WarningCircle } from '@phosphor-icons/react';
import { supportsWebGPU, WEBLLM_MODELS } from '../utils/webllmClient.js';

const CITE_TAG_RE = /(\[[^\[\]]*?(?:Trang|Slide)\s+(\d+)\])/gi;

function renderWithCitations(text, onCiteClick) {
  if (!onCiteClick) return text;
  const parts = [];
  let lastIndex = 0;
  let match;
  CITE_TAG_RE.lastIndex = 0;
  while ((match = CITE_TAG_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const label = match[1];
    const pageNum = Number(match[2]);
    parts.push(
      <button
        key={`${match.index}-${pageNum}`}
        type="button"
        className="cite-chip"
        onClick={() => onCiteClick(pageNum)}
        title={`Mở trang ${pageNum}`}
      >
        {label}
      </button>
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.map((node, idx) => <Fragment key={idx}>{node}</Fragment>);
}

export default function AiPanel({ label, run, onCiteClick }) {
  const [modelId, setModelId] = useState(WEBLLM_MODELS[0].id);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  if (!supportsWebGPU()) {
    return (
      <div className="ai-card ai-card--muted">
        <div className="ai-card__hint">
          <WarningCircle size={16} aria-hidden="true" />
          <span>Trình duyệt chưa hỗ trợ WebGPU nên không chạy được AI cục bộ. Bạn vẫn xem slide và trích dẫn bình thường.</span>
        </div>
      </div>
    );
  }

  async function start() {
    setBusy(true);
    setText('');
    setStatus('Đang khởi tạo mô hình WebLLM…');
    const show = (set) => (v) => alive.current && set(v);
    try {
      const out = await run({ modelId, onProgress: show(setStatus), onToken: show(setText) });
      if (alive.current) {
        setText(out);
        setStatus('');
      }
    } catch (e) {
      if (alive.current) setStatus(`Không chạy được AI: ${e.message}`);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <div className="ai-card">
      <div className="ai-card__controls">
        <label className="sr-only" htmlFor={`webllm-model-${label}`}>
          Chọn mô hình AI chạy trên trình duyệt
        </label>
        <div className="select-wrap">
          <Cpu size={16} aria-hidden="true" className="select-wrap__icon" />
          <select
            id={`webllm-model-${label}`}
            className="select"
            value={modelId}
            disabled={busy}
            onChange={(e) => setModelId(e.target.value)}
          >
            {WEBLLM_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn btn--secondary" disabled={busy} onClick={start}>
          {busy ? (
            <CircleNotch size={16} className="spin" aria-hidden="true" />
          ) : (
            <TextAlignLeft size={16} aria-hidden="true" />
          )}
          <span>{busy ? 'Đang chạy…' : label}</span>
        </button>
      </div>
      <p className="ai-card__meta">
        Chạy trực tiếp trên GPU của máy bạn. Lần đầu cần tải model vài trăm MB đến vài GB.
      </p>
      {status && (
        <p className="ai-card__status" role="status" aria-live="polite">
          {status}
        </p>
      )}
      {text && (
        <div className="ai-card__output">
          <p className="ai">{renderWithCitations(text, onCiteClick)}</p>
          <p className="ai-card__disclaimer">AI có thể sai, hãy đối chiếu với trang slide gốc.</p>
        </div>
      )}
    </div>
  );
}
