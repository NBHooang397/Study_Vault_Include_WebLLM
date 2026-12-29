import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowSquareOut,
  BookOpen,
  CaretDown,
  CaretLeft,
  CaretRight,
  ChatCircleText,
  FileText,
  Images,
  ListBullets,
  MagnifyingGlass,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { ask, getDeck, pageImage } from '../utils/apiClient.js';
import { answerWithAI } from '../utils/webllmClient.js';
import AiPanel from './AiPanel.jsx';

function stripMd(text) {
  return String(text || '').replace(/\*\*/g, '').replace(/\*/g, '');
}

const SLIDE_TAG_RE = /\[(Slide|Trang)\s+(\d+)\]/gi;

function renderKeyPoint(text, onJump) {
  const parts = [];
  let lastIndex = 0;
  let match;
  SLIDE_TAG_RE.lastIndex = 0;
  while ((match = SLIDE_TAG_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const label = match[0];
    const num = Number(match[2]);
    parts.push(
      <button
        key={`${match.index}-${num}`}
        type="button"
        className="cite-chip"
        onClick={() => onJump(num)}
        title={`Chuyển tới trang ${num}`}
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

export default function Reader({
  deckId,
  initialPage = 1,
  books = [],
  modal = false,
  onBack,
  onSelectDeck,
}) {
  const [deck, setDeck] = useState(null);
  const [page, setPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [tab, setTab] = useState('summary');
  const [scopeMode, setScopeMode] = useState('deck');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [showThumbs, setShowThumbs] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  const bookTitle = useMemo(() => {
    const found = books.find((b) => b.decks.some((d) => d.id === deckId));
    return found?.title || '';
  }, [books, deckId]);

  useEffect(() => {
    let active = true;
    setDeck(null);
    setLoadError('');
    setAnswer(null);
    setAsked('');
    setError('');
    getDeck(deckId)
      .then((data) => {
        if (!active) return;
        setDeck(data);
        const clamped = Math.min(Math.max(Number(initialPage) || 1, 1), data.pages || 1);
        setPage(clamped);
        setPageInput(String(clamped));
      })
      .catch((e) => {
        if (active) setLoadError(e.message);
      });
    return () => {
      active = false;
    };
  }, [deckId, initialPage]);

  useEffect(() => {
    setPageInput(String(page));
    setImgLoaded(false);
  }, [page]);

  function jumpToPage(next) {
    if (!deck) return;
    const clamped = Math.min(Math.max(next, 1), deck.pages);
    setPage(clamped);
  }

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape' && modal) {
        e.stopPropagation();
        onBack?.();
        return;
      }
      if (!deck) return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowLeft') {
        setPage((prev) => Math.max(1, prev - 1));
      } else if (e.key === 'ArrowRight') {
        setPage((prev) => Math.min(deck.pages, prev + 1));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deck, modal, onBack]);

  async function submit(e) {
    e.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 2) {
      setError('Hãy nhập ít nhất 2 ký tự để tìm kiếm.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const scope = scopeMode === 'deck' ? { deck_id: deckId } : {};
      setAnswer(await ask(trimmed, scope));
      setAsked(trimmed);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handlePageInputSubmit(e) {
    e.preventDefault();
    const num = parseInt(pageInput, 10);
    if (!Number.isNaN(num)) {
      jumpToPage(num);
    } else {
      setPageInput(String(page));
    }
  }

  const backLabel = modal ? 'Đóng' : 'Thư viện';
  const shellClass = modal ? 'reader-shell reader-shell--modal' : 'container reader-shell';

  if (!deck) {
    return (
      <div className={shellClass}>
        <div className="reader-topbar">
          <button type="button" className="btn btn--ghost" onClick={onBack}>
            {modal ? <X size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}
            <span>{backLabel}</span>
          </button>
        </div>
        {loadError ? (
          <div className="alert alert--error" role="alert">
            <WarningCircle size={18} aria-hidden="true" />
            <span>{loadError}</span>
          </div>
        ) : (
          <div className="reader-skeleton" aria-busy="true" aria-label="Đang tải bài giảng">
            <div className="skeleton skeleton--stage" />
            <div className="skeleton skeleton--aside" />
          </div>
        )}
      </div>
    );
  }

  const info = deck.page_list[page - 1];
  const summary = deck.summary;
  const progressPct = deck.pages > 0 ? Math.round((page / deck.pages) * 100) : 0;

  return (
    <div className={shellClass}>
      <div className="reader-topbar">
        <div className="reader-topbar__left">
          <button type="button" className="btn btn--ghost" onClick={onBack}>
            {modal ? <ArrowLeft size={16} aria-hidden="true" /> : <ArrowLeft size={16} aria-hidden="true" />}
            <span>{modal ? 'Về bàn sách' : 'Thư viện'}</span>
          </button>
          <div className="reader-title-group">
            {bookTitle && <span className="reader-kicker">{bookTitle}</span>}
            <h1 className="reader-title">{deck.title}</h1>
          </div>
        </div>

        <div className="reader-topbar__right">
          <span className="meta-counter">
            <BookOpen size={15} aria-hidden="true" />
            <span>
              Trang {page}/{deck.pages}
            </span>
          </span>
          {deck.pptx_url && (
            <a
              className="btn btn--secondary btn--sm"
              href={deck.pptx_url}
              target="_blank"
              rel="noreferrer"
            >
              <span>Tải PPTX</span>
              <ArrowSquareOut size={15} aria-hidden="true" />
            </a>
          )}
          {modal && (
            <button
              type="button"
              className="icon-btn"
              onClick={onBack}
              aria-label="Đóng cửa sổ slide"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="reader-layout">
        <section className="reader-stage" aria-label="Trình xem slide">
          <div className="slide-frame">
            {!imgLoaded && <div className="slide-frame__loading" aria-hidden="true" />}
            <img
              className={`slide-img ${imgLoaded ? 'is-loaded' : ''}`}
              src={pageImage(deckId, page)}
              alt={info?.title ? `Trang ${page}: ${info.title}` : `Trang ${page}`}
              onLoad={() => setImgLoaded(true)}
            />
          </div>

          <div className="progress-track" aria-hidden="true">
            <div className="progress-track__fill" style={{ width: `${progressPct}%` }} />
          </div>

          <nav className="stage-controls" aria-label="Điều hướng trang slide">
            <div className="stage-controls__nav">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={page <= 1}
                onClick={() => jumpToPage(page - 1)}
              >
                <CaretLeft size={16} aria-hidden="true" />
                <span>Trước</span>
              </button>

              <form className="page-jump" onSubmit={handlePageInputSubmit}>
                <label className="sr-only" htmlFor="page-jump-input">
                  Số trang
                </label>
                <input
                  id="page-jump-input"
                  className="page-jump__input"
                  type="number"
                  min={1}
                  max={deck.pages}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={handlePageInputSubmit}
                />
                <span className="page-jump__total">/ {deck.pages}</span>
              </form>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={page >= deck.pages}
                onClick={() => jumpToPage(page + 1)}
              >
                <span>Sau</span>
                <CaretRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="stage-controls__meta">
              <span className="keycap">←</span>
              <span className="keycap">→</span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-expanded={showThumbs}
                onClick={() => setShowThumbs((v) => !v)}
              >
                <Images size={16} aria-hidden="true" />
                <span>{showThumbs ? 'Ẩn ảnh nhỏ' : 'Dải trang'}</span>
              </button>
            </div>
          </nav>

          {showThumbs && (
            <div className="thumb-strip" role="list" aria-label="Danh sách trang">
              {deck.page_list.map((p) => (
                <button
                  key={p.page}
                  type="button"
                  role="listitem"
                  className={`thumb-item ${p.page === page ? 'is-active' : ''}`}
                  aria-current={p.page === page ? 'page' : undefined}
                  onClick={() => jumpToPage(p.page)}
                >
                  <img src={pageImage(deckId, p.page)} alt="" loading="lazy" />
                  <span className="thumb-item__num">{p.page}</span>
                </button>
              ))}
            </div>
          )}

          {info?.visual && (
            <div className="visual-note">
              <WarningCircle size={16} aria-hidden="true" />
              <p>
                <strong>Mô tả hình (AI, có thể sai):</strong> {info.visual}
              </p>
            </div>
          )}

          <details className="disclosure">
            <summary className="disclosure__summary">
              <span className="disclosure__title">
                <FileText size={16} aria-hidden="true" />
                <span>Nội dung văn bản & ghi chú trang {page}</span>
                {info?.needs_ocr && <span className="tag tag--warn">Cần kiểm tra OCR</span>}
              </span>
              <CaretDown size={16} className="disclosure__caret" aria-hidden="true" />
            </summary>
            <div className="disclosure__body">
              <h3 className="page-text-title">{info?.title}</h3>
              <p className="page-text-content">{info?.text || 'Trang này chưa có văn bản trích xuất.'}</p>
            </div>
          </details>
        </section>

        <aside className="reader-aside" aria-label="Tóm tắt và hỏi đáp">
          <div className="segmented" role="group" aria-label="Chế độ xem">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={tab === 'summary'}
              onClick={() => setTab('summary')}
            >
              <ListBullets size={16} aria-hidden="true" />
              <span>Tóm tắt</span>
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={tab === 'ask'}
              onClick={() => setTab('ask')}
            >
              <ChatCircleText size={16} aria-hidden="true" />
              <span>Hỏi đáp</span>
            </button>
          </div>

          {tab === 'summary' && (
            <div className="aside-section">
              <div className="panel-block">
                <div className="panel-block__head">
                  <h2 className="panel-block__title">Tổng quan bài học</h2>
                  <span className={`tag ${summary?.mode === 'llm' ? 'tag--sage' : ''}`}>
                    {summary?.mode === 'llm' ? 'Tóm tắt biên soạn' : 'Trích xuất tự động'}
                  </span>
                </div>
                <p className="panel-block__text">
                  {summary?.overview ? renderKeyPoint(summary.overview, jumpToPage) : 'Chưa có tóm tắt.'}
                </p>
              </div>

              {summary?.key_points?.length > 0 && (
                <div className="panel-block">
                  <h2 className="panel-block__title">Ý chính trích xuất</h2>
                  <ul className="key-points">
                    {summary.key_points.map((k, i) => (
                      <li key={i}>{renderKeyPoint(k, jumpToPage)}</li>
                    ))}
                  </ul>
                </div>
              )}

              {summary?.section_summaries?.length > 0 && (
                <div className="panel-block">
                  <h2 className="panel-block__title">Tóm tắt theo từng phần</h2>
                  <div className="section-list">
                    {summary.section_summaries.map((sec, idx) => (
                      <details key={idx} className="section-item" open={idx === 0}>
                        <summary className="section-item__head">
                          <span className="tag">{sec.range}</span>
                          <span className="section-item__heading">{sec.heading}</span>
                        </summary>
                        <ul className="section-item__body">
                          {sec.summary
                            .split('\n')
                            .filter(Boolean)
                            .map((line, li) => (
                              <li key={li}>{renderKeyPoint(line.replace(/^- /, ''), jumpToPage)}</li>
                            ))}
                        </ul>
                      </details>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'ask' && (
            <div className="aside-section">
              <form className="ask-form" onSubmit={submit}>
                <div className="scope-toggle" role="group" aria-label="Phạm vi tìm kiếm">
                  <button
                    type="button"
                    className="scope-pill"
                    aria-pressed={scopeMode === 'deck'}
                    onClick={() => setScopeMode('deck')}
                  >
                    Trong bài này
                  </button>
                  <button
                    type="button"
                    className="scope-pill"
                    aria-pressed={scopeMode === 'all'}
                    onClick={() => setScopeMode('all')}
                  >
                    Toàn kho tài liệu
                  </button>
                </div>

                <label className="sr-only" htmlFor="deck-question-input">
                  Câu hỏi về tài liệu
                </label>
                <div className="search-row">
                  <MagnifyingGlass size={16} className="search-row__icon" aria-hidden="true" />
                  <input
                    id="deck-question-input"
                    className="input search-row__input"
                    value={question}
                    maxLength={300}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder={scopeMode === 'deck' ? 'Hỏi về bài giảng này' : 'Hỏi xuyên suốt 5 bộ sách'}
                  />
                  <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>
                    {busy ? 'Đang tìm…' : 'Hỏi'}
                  </button>
                </div>
              </form>

              {error && (
                <div className="alert alert--error" role="alert">
                  <WarningCircle size={16} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {answer && !answer.found && (
                <div className="empty-state">
                  <p>{answer.message}</p>
                  <span>Thử diễn đạt ngắn gọn hơn hoặc chuyển phạm vi sang Toàn kho tài liệu.</span>
                </div>
              )}

              {answer?.extracted_answer?.length > 0 && (
                <div className="extracted-card">
                  <div className="panel-block__head">
                    <h2 className="panel-block__title">Trả lời trực tiếp từ slide</h2>
                    <span className="tag tag--sage">Nguyên văn</span>
                  </div>
                  <ul className="key-points">
                    {answer.extracted_answer.map((item, idx) => {
                      const isCurrentDeck = item.deck_id === deckId;
                      return (
                        <li key={`${item.deck_id}-${item.page}-${idx}`}>
                          <span>{stripMd(item.text)} </span>
                          <button
                            type="button"
                            className="cite-chip"
                            onClick={() => {
                              if (isCurrentDeck) {
                                jumpToPage(item.page);
                              } else if (onSelectDeck) {
                                onSelectDeck(item.deck_id, item.page);
                              }
                            }}
                          >
                            {isCurrentDeck ? `[Trang ${item.page}]` : item.label}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {answer?.found && (
                <AiPanel
                  key={`${asked}-${answer.context_for_client}`}
                  label="AI diễn giải thêm (WebLLM)"
                  run={(o) => answerWithAI({ ...o, question: asked, context: answer.context_for_client })}
                  onCiteClick={scopeMode === 'deck' ? jumpToPage : undefined}
                />
              )}

              {answer?.citations?.length > 0 && (
                <div className="citations-list">
                  <h2 className="panel-block__title">Trích dẫn tìm thấy ({answer.citations.length})</h2>
                  {answer.citations.map((c) => {
                    const isCurrentDeck = c.deck_id === deckId;
                    return (
                      <article key={`${c.deck_id}-${c.page}`} className="citation-card">
                        <div className="citation-card__top">
                          <span className="tag tag--sage">
                            {isCurrentDeck ? `Trang ${c.page}` : c.label.replace(/^\[|\]$/g, '')}
                          </span>
                          <span className="citation-card__score">{c.score.toFixed(4)}</span>
                        </div>
                        <button
                          type="button"
                          className="citation-card__title"
                          onClick={() => {
                            if (isCurrentDeck) {
                              jumpToPage(c.page);
                            } else if (onSelectDeck) {
                              onSelectDeck(c.deck_id, c.page);
                            }
                          }}
                        >
                          {c.title}
                        </button>
                        <p className="citation-card__snippet">{stripMd(c.snippet)}</p>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
