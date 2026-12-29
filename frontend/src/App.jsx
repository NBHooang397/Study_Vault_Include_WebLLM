import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  BookOpenText,
  Books,
  CalendarBlank,
  CaretDown,
  CaretLeft,
  CaretRight,
  Clock,
  CloudRain,
  Cube,
  FileText,
  MagnifyingGlass,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Moon,
  MusicNotes,
  SpeakerSlash,
  SquaresFour,
  Sun,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import AiPanel from './components/AiPanel.jsx';
import IntroOverlay from './components/IntroOverlay.jsx';
import Reader from './components/Reader.jsx';
import SceneCanvas from './scene/SceneCanvas.jsx';
import {
  cleanBookTitle,
  cleanDeckTitle,
  computeDaysUntil,
  ROMANS,
  shortBookTitle,
} from './scene/textures.js';
import {
  ask,
  getBooks,
  getHealth,
  getSlidePhotosManifest,
  pageImage,
} from './utils/apiClient.js';
import { soundscape } from './utils/soundscape.js';
import { answerWithAI } from './utils/webllmClient.js';

function stripMd(text) {
  return String(text || '').replace(/\*\*/g, '').replace(/\*/g, '');
}

const WEATHERS = ['sunny', 'rain', 'leaves', 'birds'];

function getInitialDeadline() {
  try {
    const raw = localStorage.getItem('study-vault-deadline');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getInitialViewMode() {
  try {
    const saved = localStorage.getItem('study-vault-view');
    if (saved === '2d' || saved === '3d') return saved;
  } catch {
    // ignore storage errors
  }
  return '3d';
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

export default function App() {
  const reducedMotion = useReducedMotion();

  const [books, setBooks] = useState([]);
  const [health, setHealth] = useState(null);
  const [manifest, setManifest] = useState({ byDeck: {}, byBook: {}, featured: [] });
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState(getInitialViewMode);

  // 3D Lab & Book state: 'shelf' | 'inspect' | 'reading' | 'closing'
  const [activeBookId, setActiveBookId] = useState(null);
  const [bookPhase, setBookPhase] = useState('shelf');
  const [zoomed, setZoomed] = useState(false);
  const [spreadIndex, setSpreadIndex] = useState(0); // 0 = Contents, 1..N = Chapter
  const [hoveredHint, setHoveredHint] = useState(null);
  const pendingBookRef = useRef(null);

  // Real-time Lab Environment state (Wall Calendar Deadline, Weather, Day/Night Lighting)
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState(
    () => WEATHERS[Math.floor(Math.random() * WEATHERS.length)]
  );
  const [lightMode, setLightMode] = useState('auto'); // 'auto' | 'day' | 'night'
  const [deadline, setDeadline] = useState(getInitialDeadline);
  const [deadlineModalOpen, setDeadlineModalOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDate, setDraftDate] = useState('');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  const isNight =
    lightMode === 'night'
      ? true
      : lightMode === 'day'
      ? false
      : now.getHours() < 6 || now.getHours() >= 18;

  function openDeadlineModal() {
    setDraftTitle(deadline?.title || '');
    setDraftDate(deadline?.date || '');
    setDeadlineModalOpen(true);
  }

  function saveDeadline(e) {
    e.preventDefault();
    if (!draftDate) return;
    const next = { title: draftTitle.trim() || 'Deadline học tập', date: draftDate };
    setDeadline(next);
    try {
      localStorage.setItem('study-vault-deadline', JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setDeadlineModalOpen(false);
  }

  function clearDeadline() {
    setDeadline(null);
    try {
      localStorage.removeItem('study-vault-deadline');
    } catch {
      // ignore storage errors
    }
    setDeadlineModalOpen(false);
  }

  function cycleWeather() {
    setWeather((w) => WEATHERS[(WEATHERS.indexOf(w) + 1) % WEATHERS.length]);
  }

  function cycleLightMode() {
    setLightMode((m) => (m === 'auto' ? 'day' : m === 'day' ? 'night' : 'auto'));
  }

  // Intro overlay (plays on initial load in 3D mode, adaptive Day/Night vintage paper)
  const [showIntro, setShowIntro] = useState(() => getInitialViewMode() === '3d');
  const [introDone, setIntroDone] = useState(() => getInitialViewMode() !== '3d');

  // Ambient study audio & rain soundscape
  const [musicOn, setMusicOn] = useState(true);
  const [rainSoundOn, setRainSoundOn] = useState(true);

  // Slide Reader state (modal overlay in 3D mode, full view in 2D mode)
  const [readerTarget, setReaderTarget] = useState(null); // { deckId, page, origin }
  const readerBackdropRef = useRef(null);
  const readerModalRef = useRef(null);
  const closingReaderRef = useRef(false);

  // 3D floating search modal
  const [searchOpen, setSearchOpen] = useState(false);

  // Sync soundscape with music & rain states
  useEffect(() => {
    soundscape.setMusicEnabled(musicOn);
  }, [musicOn]);

  useEffect(() => {
    soundscape.setRainActive(weather === 'rain' && rainSoundOn);
  }, [weather, rainSoundOn]);

  // Unlock Web Audio cleanly on first user interaction anywhere in the app
  useEffect(() => {
    function handleFirstGesture() {
      soundscape.unlock();
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    }
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  function toggleMusic() {
    soundscape.unlock();
    setMusicOn((prev) => !prev);
  }

  function toggleRainSound() {
    soundscape.unlock();
    setRainSoundOn((prev) => !prev);
  }

  // 2D Library filters
  const [activeBookFilter, setActiveBookFilter] = useState('all');
  const [deckFilter, setDeckFilter] = useState('');

  // Global search state (works in both 3D and 2D modes)
  const [query, setQuery] = useState('');
  const [searchResult, setSearchResult] = useState(null);
  const [askedQuery, setAskedQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('study-vault-view', viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  function loadLibrary() {
    setError('');
    Promise.all([
      getBooks(),
      getHealth().catch(() => null),
      getSlidePhotosManifest(),
    ])
      .then(([booksData, healthData, manifestData]) => {
        setBooks(booksData);
        setHealth(healthData);
        setManifest(manifestData);
      })
      .catch((e) => setError(e.message));
  }

  useEffect(() => {
    loadLibrary();
  }, []);

  const totalDecks = useMemo(
    () => books.reduce((sum, b) => sum + b.decks.length, 0),
    [books]
  );

  const activeBookIndex = useMemo(
    () => books.findIndex((b) => b.id === activeBookId),
    [books, activeBookId]
  );
  const activeBook = activeBookIndex >= 0 ? books[activeBookIndex] : null;
  const activeDeck =
    activeBook && bookPhase === 'reading' && spreadIndex > 0
      ? activeBook.decks[spreadIndex - 1] || null
      : null;
  const maxSpread = activeBook ? activeBook.decks.length : 0;

  // Real extracted specimen photos for the active chapter's multi-layer 3D pop-up cutouts
  const chapterSpecimenPhotos = useMemo(() => {
    if (!activeDeck || activeDeck.external) return [];
    const byDeck = manifest?.byDeck?.[activeDeck.id] || [];
    if (byDeck.length >= 2) return byDeck.slice(0, 2);
    const fallback = [...byDeck];
    const byBook = manifest?.byBook?.[activeBook?.id] || [];
    for (const p of byBook) {
      if (fallback.length >= 2) break;
      if (!fallback.some((x) => x.url === p.url)) fallback.push(p);
    }
    return fallback.slice(0, 2);
  }, [activeDeck, activeBook?.id, manifest]);

  // Keyboard shortcuts while on the 3D desk (when Reader modal is closed)
  useEffect(() => {
    if (viewMode !== '3d' || readerTarget) return;
    function onKeyDown(e) {
      if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
        return;
      }
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (!activeBook) return;
      if (e.key === 'Escape') {
        if (searchResult) {
          clearSearch();
        } else if (bookPhase === 'reading' && zoomed) {
          setZoomed(false);
        } else {
          setActiveBookId(null);
          setBookPhase('shelf');
          setZoomed(false);
          setSpreadIndex(0);
        }
        return;
      }
      if (bookPhase === 'inspect' && e.key === 'Enter') {
        setBookPhase('reading');
        return;
      }
      if (bookPhase === 'reading') {
        if (e.key === 'ArrowRight') {
          setSpreadIndex((prev) => Math.min(maxSpread, prev + 1));
        } else if (e.key === 'ArrowLeft') {
          setSpreadIndex((prev) => Math.max(0, prev - 1));
        } else if (e.key.toLowerCase() === 'z') {
          setZoomed((z) => !z);
        } else if (e.key === 'Enter' && activeDeck) {
          handleOpenDeck(activeDeck, 1);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, readerTarget, searchOpen, activeBook, bookPhase, zoomed, maxSpread, activeDeck, searchResult]);

  function sync3DToDeck(deckId) {
    for (const b of books) {
      const idx = b.decks.findIndex((d) => d.id === deckId);
      if (idx >= 0) {
        setActiveBookId(b.id);
        setBookPhase('reading');
        setSpreadIndex(idx + 1);
        return;
      }
    }
  }

  function handleSelectBookOnShelf(book) {
    setSearchResult(null);
    if (activeBookId && bookPhase !== 'shelf' && activeBookId !== book.id) {
      // Smoothly close current book back to shelf first, then pull out the next book
      pendingBookRef.current = book;
      setZoomed(false);
      setBookPhase('closing');
      return;
    }
    pendingBookRef.current = null;
    setActiveBookId(book.id);
    setBookPhase('inspect');
    setZoomed(false);
    setSpreadIndex(0);
  }

  function handleReturnToShelf() {
    if (!activeBookId || bookPhase === 'shelf' || bookPhase === 'closing') return;
    pendingBookRef.current = null;
    setZoomed(false);
    setBookPhase('closing');
  }

  function handleCloseComplete() {
    const nextBook = pendingBookRef.current;
    pendingBookRef.current = null;
    if (nextBook) {
      setActiveBookId(nextBook.id);
      setBookPhase('inspect');
      setZoomed(false);
      setSpreadIndex(0);
    } else {
      setActiveBookId(null);
      setBookPhase('shelf');
      setZoomed(false);
      setSpreadIndex(0);
    }
  }

  function fallbackOrigin() {
    return {
      x: window.innerWidth * 0.58,
      y: window.innerHeight * 0.44,
    };
  }

  function handleOpenDeck(deck, page = 1, origin = null) {
    if (!deck) return;
    if (deck.external && deck.pptx_url) {
      window.open(deck.pptx_url, '_blank', 'noopener,noreferrer');
      return;
    }
    closingReaderRef.current = false;
    setSearchResult(null);
    setSearchOpen(false);
    sync3DToDeck(deck.id);
    setReaderTarget({ deckId: deck.id, page, origin: origin || fallbackOrigin() });
  }

  function handleOpenPhoto(deckId, page = 1, origin = null) {
    closingReaderRef.current = false;
    setSearchResult(null);
    setSearchOpen(false);
    sync3DToDeck(deckId);
    setReaderTarget({ deckId, page, origin: origin || fallbackOrigin() });
  }

  const closeReader = useCallback(() => {
    if (closingReaderRef.current) return;
    if (viewMode !== '3d' || reducedMotion || !readerModalRef.current || !readerTarget) {
      setReaderTarget(null);
      return;
    }
    closingReaderRef.current = true;
    const modalEl = readerModalRef.current;
    const backdropEl = readerBackdropRef.current;
    const rect = modalEl.getBoundingClientRect();
    const origin = readerTarget.origin || fallbackOrigin();
    const dx = origin.x - (rect.left + rect.width / 2);
    const dy = origin.y - (rect.top + rect.height / 2);

    gsap.killTweensOf(modalEl);
    if (backdropEl) {
      gsap.killTweensOf(backdropEl);
      gsap.to(backdropEl, { opacity: 0, duration: 0.24, ease: 'power2.in' });
    }
    gsap.to(modalEl, {
      x: dx,
      y: dy,
      scale: 0.24,
      opacity: 0,
      duration: 0.28,
      ease: 'power3.in',
      onComplete: () => {
        closingReaderRef.current = false;
        setReaderTarget(null);
      },
    });
  }, [viewMode, reducedMotion, readerTarget]);

  // Smooth Pop-Up -> Slide Reader Modal morph expansion animation
  useLayoutEffect(() => {
    if (viewMode !== '3d' || !readerTarget || !readerModalRef.current) return;
    if (reducedMotion) return;

    const modalEl = readerModalRef.current;
    const backdropEl = readerBackdropRef.current;
    const rect = modalEl.getBoundingClientRect();
    const origin = readerTarget.origin || fallbackOrigin();
    const dx = origin.x - (rect.left + rect.width / 2);
    const dy = origin.y - (rect.top + rect.height / 2);

    gsap.killTweensOf(modalEl);
    if (backdropEl) {
      gsap.killTweensOf(backdropEl);
      gsap.fromTo(
        backdropEl,
        { opacity: 0 },
        { opacity: 1, duration: 0.28, ease: 'power2.out' }
      );
    }
    gsap.fromTo(
      modalEl,
      { x: dx, y: dy, scale: 0.22, opacity: 0.3, borderRadius: 22 },
      {
        x: 0,
        y: 0,
        scale: 1,
        opacity: 1,
        borderRadius: 18,
        duration: 0.48,
        ease: 'expo.out',
        clearProps: 'transform,borderRadius',
      }
    );
  }, [readerTarget?.deckId, readerTarget?.page, viewMode, reducedMotion]);

  async function handleGlobalSearch(e) {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchError('Nhập ít nhất 2 ký tự để tra cứu.');
      return;
    }
    setSearching(true);
    setSearchError('');
    try {
      const scope =
        viewMode === '2d' && activeBookFilter !== 'all'
          ? { book_id: activeBookFilter }
          : {};
      const res = await ask(trimmed, scope);
      setSearchResult(res);
      setAskedQuery(trimmed);
    } catch (err) {
      setSearchError(err.message);
    } finally {
      setSearching(false);
    }
  }

  function clearSearch() {
    setQuery('');
    setSearchResult(null);
    setAskedQuery('');
    setSearchError('');
  }

  const visibleBooks2D = useMemo(() => {
    const q = deckFilter.trim().toLowerCase();
    return books
      .filter((b) => activeBookFilter === 'all' || b.id === activeBookFilter)
      .map((b) => ({
        ...b,
        decks: q ? b.decks.filter((d) => cleanDeckTitle(d.title).toLowerCase().includes(q)) : b.decks,
      }))
      .filter((b) => b.decks.length > 0);
  }, [books, activeBookFilter, deckFilter]);

  const searchResultsBody = (searchError || searchResult) && (
    <>
      {searchError && (
        <div className="alert alert--error" role="alert">
          <WarningCircle size={16} aria-hidden="true" />
          <span>{searchError}</span>
        </div>
      )}

      {searchResult && (
        <div className="search-results">
          <div className="search-results__head">
            <h2>
              {searchResult.found
                ? `Kết quả cho "${askedQuery}" (${searchResult.citations.length} trích dẫn)`
                : `Không tìm thấy kết quả cho "${askedQuery}"`}
            </h2>
            <button type="button" className="btn btn--ghost btn--sm" onClick={clearSearch}>
              <X size={15} aria-hidden="true" />
              <span>Xóa kết quả</span>
            </button>
          </div>

          {!searchResult.found ? (
            <p className="search-results__empty">{searchResult.message}</p>
          ) : (
            <>
              {searchResult.extracted_answer?.length > 0 && (
                <div className="extracted-card">
                  <div className="panel-block__head">
                    <h3 className="panel-block__title">Trả lời trực tiếp từ slide</h3>
                    <span className="tag tag--sage">Nguyên văn</span>
                  </div>
                  <ul className="key-points">
                    {searchResult.extracted_answer.map((item, idx) => (
                      <li key={`${item.deck_id}-${item.page}-${idx}`}>
                        <span>{stripMd(item.text)} </span>
                        <button
                          type="button"
                          className="cite-chip"
                          onClick={() => handleOpenPhoto(item.deck_id, item.page)}
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <AiPanel
                key={`${askedQuery}-${searchResult.context_for_client}`}
                label="AI diễn giải thêm (WebLLM)"
                run={(o) =>
                  answerWithAI({
                    ...o,
                    question: askedQuery,
                    context: searchResult.context_for_client,
                  })
                }
              />

              <div className="citation-grid">
                {searchResult.citations.map((c) => (
                  <article key={`${c.deck_id}-${c.page}`} className="citation-card">
                    <div className="citation-card__top">
                      <span className="tag tag--sage">
                        {c.label.replace(/^\[|\]$/g, '')}
                      </span>
                      <span className="citation-card__score">{c.score.toFixed(4)}</span>
                    </div>
                    <button
                      type="button"
                      className="citation-card__title"
                      onClick={() => handleOpenPhoto(c.deck_id, c.page)}
                    >
                      {c.title}
                    </button>
                    <p className="citation-card__snippet">{stripMd(c.snippet)}</p>
                    <button
                      type="button"
                      className="citation-card__link"
                      onClick={() => handleOpenPhoto(c.deck_id, c.page)}
                    >
                      <span>Mở trang {c.page}</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );

  const topBar = (
    <header className="topbar">
      <div className="topbar__inner">
        <button
          type="button"
          className="brand"
          onClick={() => {
            setReaderTarget(null);
            setSearchResult(null);
            if (viewMode === '3d') {
              handleReturnToShelf();
            }
          }}
          aria-label="Về bàn sách chính Study Vault"
        >
          <BookOpenText size={20} className="brand__icon" aria-hidden="true" />
          <span className="brand__name">Study Vault</span>
        </button>

        <form className="topbar-search" onSubmit={handleGlobalSearch}>
          <label className="sr-only" htmlFor="global-search-input">
            Tìm kiếm trong toàn bộ tài liệu
          </label>
          <MagnifyingGlass size={16} className="topbar-search__icon" aria-hidden="true" />
          <input
            id="global-search-input"
            className="topbar-search__input"
            value={query}
            maxLength={300}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong 5 bộ sách hoặc đặt câu hỏi"
          />
          {query && (
            <button
              type="button"
              className="icon-btn icon-btn--inline"
              onClick={clearSearch}
              aria-label="Xóa từ khóa"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
          <button type="submit" className="btn btn--primary btn--sm" disabled={searching}>
            {searching ? 'Đang tìm…' : 'Tra cứu'}
          </button>
        </form>

        <div className="topbar__right">
          {health && (
            <span className="meta-stat" title={health.semantic ? 'Tìm kiếm lai BM25 + E5' : 'Tìm kiếm từ khóa BM25'}>
              {books.length} bộ · {health.pages} trang
            </span>
          )}
          {viewMode === '3d' && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={cycleLightMode}
              title="Chuyển ánh sáng phòng lab (Theo giờ thực / Ban ngày / Ban đêm)"
            >
              {lightMode === 'auto' ? (
                <Clock size={15} aria-hidden="true" />
              ) : lightMode === 'day' ? (
                <Sun size={15} aria-hidden="true" />
              ) : (
                <Moon size={15} aria-hidden="true" />
              )}
              <span>
                {lightMode === 'auto' ? 'Theo giờ thực' : lightMode === 'day' ? 'Ban ngày' : 'Ban đêm'}
              </span>
            </button>
          )}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              setReaderTarget(null);
              setViewMode((m) => (m === '3d' ? '2d' : '3d'));
            }}
          >
            {viewMode === '3d' ? (
              <>
                <SquaresFour size={16} aria-hidden="true" />
                <span>Danh sách 2D</span>
              </>
            ) : (
              <>
                <Cube size={16} aria-hidden="true" />
                <span>Bàn đọc 3D</span>
              </>
            )}
          </button>
        </div>
      </div>

      {(searchError || searchResult) && (
        <div className="search-popover" role="region" aria-label="Kết quả tra cứu">
          {searchResultsBody}
        </div>
      )}
    </header>
  );

  // Full 2D Library mode (or fallback for low-spec / mobile devices)
  if (viewMode === '2d') {
    if (readerTarget) {
      return (
        <div className="app-shell app-shell--2d">
          {topBar}
          <Reader
            key={`${readerTarget.deckId}:${readerTarget.page}`}
            deckId={readerTarget.deckId}
            initialPage={readerTarget.page}
            books={books}
            onBack={() => setReaderTarget(null)}
            onSelectDeck={(deckId, page) => handleOpenPhoto(deckId, page)}
          />
        </div>
      );
    }

    return (
      <div className="app-shell app-shell--2d">
        {topBar}
        <main className="container home-main">
          <section className="hero-2d">
            <h1 className="hero-2d__title">Tài liệu học tập vi sinh vật và bệnh truyền nhiễm</h1>
            <p className="hero-2d__lead">
              Tra cứu {books.length || 5} bộ sách và {totalDecks || '…'} bài giảng. Bấm vào từng bài để mở slide, tóm tắt và hỏi đáp có trích dẫn.
            </p>
          </section>

          {error && (
            <div className="alert alert--error alert--row" role="alert">
              <span>Không tải được thư viện: {error}</span>
              <button type="button" className="btn btn--secondary btn--sm" onClick={loadLibrary}>
                Thử lại
              </button>
            </div>
          )}

          {!error && !books.length && (
            <section className="loading-grid" aria-busy="true">
              <p className="loading-note">Đang tải danh mục sách…</p>
              <div className="deck-grid">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="skeleton skeleton--card" />
                ))}
              </div>
            </section>
          )}

          {books.length > 0 && (
            <>
              <div className="library-toolbar">
                <div className="filter-pills" role="group" aria-label="Lọc theo bộ sách">
                  <button
                    type="button"
                    className="filter-pill"
                    aria-pressed={activeBookFilter === 'all'}
                    onClick={() => setActiveBookFilter('all')}
                  >
                    <Books size={15} aria-hidden="true" />
                    <span>Tất cả ({totalDecks})</span>
                  </button>
                  {books.map((book) => (
                    <button
                      key={book.id}
                      type="button"
                      className="filter-pill"
                      aria-pressed={activeBookFilter === book.id}
                      onClick={() => setActiveBookFilter(book.id)}
                    >
                      <span>{shortBookTitle(book.title)}</span>
                      <span className="filter-pill__count">{book.decks.length}</span>
                    </button>
                  ))}
                </div>

                <div className="deck-filter">
                  <label className="sr-only" htmlFor="deck-filter-input">
                    Lọc tên bài giảng
                  </label>
                  <MagnifyingGlass size={15} className="deck-filter__icon" aria-hidden="true" />
                  <input
                    id="deck-filter-input"
                    className="input deck-filter__input"
                    value={deckFilter}
                    onChange={(e) => setDeckFilter(e.target.value)}
                    placeholder="Lọc tên bài"
                  />
                </div>
              </div>

              {visibleBooks2D.length === 0 ? (
                <div className="empty-state">
                  <p>Không có bài giảng khớp "{deckFilter}".</p>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setDeckFilter('');
                      setActiveBookFilter('all');
                    }}
                  >
                    Đặt lại bộ lọc
                  </button>
                </div>
              ) : (
                visibleBooks2D.map((book, bIdx) => (
                  <section key={book.id} className="book-section" aria-labelledby={`book-${book.id}`}>
                    <div className="book-section__head">
                      <h2 id={`book-${book.id}`} className="book-section__title">
                        Tập {ROMANS[bIdx] || bIdx + 1} · {cleanBookTitle(book.title)}
                      </h2>
                      <span className="meta-stat">{book.decks.length} chương</span>
                    </div>

                    {book.summary?.overview && (
                      <details className="disclosure disclosure--compact">
                        <summary className="disclosure__summary">
                          <span className="disclosure__title">
                            <FileText size={15} aria-hidden="true" />
                            <span>Tóm tắt bộ sách</span>
                          </span>
                          <CaretDown size={15} className="disclosure__caret" aria-hidden="true" />
                        </summary>
                        <div className="disclosure__body">
                          <p className="page-text-content">{book.summary.overview}</p>
                        </div>
                      </details>
                    )}

                    <div className="deck-grid">
                      {book.decks.map((d) =>
                        d.external ? (
                          <a
                            key={d.id}
                            className="deck-card deck-card--external"
                            href={d.pptx_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <div className="deck-card__media deck-card__media--external">
                              <ArrowSquareOut size={24} aria-hidden="true" />
                              <span>Liên kết Google Drive</span>
                            </div>
                            <div className="deck-card__body">
                              <span className="deck-card__title">{cleanDeckTitle(d.title)}</span>
                              <span className="deck-card__cta">
                                <span>Mở tài liệu gốc</span>
                                <ArrowSquareOut size={14} aria-hidden="true" />
                              </span>
                            </div>
                          </a>
                        ) : (
                          <button
                            key={d.id}
                            type="button"
                            className="deck-card"
                            onClick={() => handleOpenDeck(d, 1)}
                          >
                            <div className="deck-card__media">
                              <img
                                src={pageImage(d.id, 1)}
                                alt={`Trang bìa ${cleanDeckTitle(d.title)}`}
                                loading="lazy"
                              />
                              <span className="deck-card__pages">{d.pages} tr.</span>
                            </div>
                            <div className="deck-card__body">
                              <span className="deck-card__title">{cleanDeckTitle(d.title)}</span>
                              <span className="deck-card__cta">
                                <span>Mở bài học</span>
                                <ArrowRight size={14} aria-hidden="true" />
                              </span>
                            </div>
                          </button>
                        )
                      )}
                    </div>
                  </section>
                ))
              )}
            </>
          )}
        </main>
      </div>
    );
  }

  // Primary Interactive 3D Vintage Pop-Up Book Desk Mode (fullscreen, no top taskbar)
  const lightLabel =
    lightMode === 'auto' ? 'Theo giờ thực' : lightMode === 'day' ? 'Ban ngày' : 'Ban đêm';

  return (
    <div className="app-shell app-shell--3d">
      <div className="desk-stage">
        {error && (
          <div className="desk-error" role="alert">
            <WarningCircle size={18} aria-hidden="true" />
            <span>Không tải được thư viện: {error}</span>
            <button type="button" className="btn btn--secondary btn--sm" onClick={loadLibrary}>
              Thử lại
            </button>
          </div>
        )}

        <SceneCanvas
          books={books}
          manifest={manifest}
          activeBookId={activeBookId}
          bookPhase={bookPhase}
          zoomed={zoomed}
          spreadIndex={spreadIndex}
          specimenPhotos={chapterSpecimenPhotos}
          modalOpen={Boolean(readerTarget || deadlineModalOpen || searchOpen)}
          introDone={introDone}
          reducedMotion={reducedMotion}
          now={now}
          isNight={isNight}
          weather={weather}
          deadline={deadline}
          onOpenDeadline={openDeadlineModal}
          onCycleWeather={cycleWeather}
          onSelectBook={handleSelectBookOnShelf}
          onSpreadChange={(next) => setSpreadIndex(next)}
          onOpenDeck={handleOpenDeck}
          onOpenPhoto={handleOpenPhoto}
          onHover={setHoveredHint}
          onCloseComplete={handleCloseComplete}
          onSwitch2D={() => setViewMode('2d')}
        />

        {/* Adaptive Day/Night Vintage Paper Intro Overlay */}
        {showIntro && (
          <IntroOverlay
            isNight={isNight}
            reducedMotion={reducedMotion}
            onInteract={() => soundscape.unlock()}
            onDone={() => {
              setShowIntro(false);
              setIntroDone(true);
            }}
          />
        )}

        {/* Floating Vintage Parchment Overview Card (left of floating book in 'inspect' stage) */}
        {bookPhase === 'inspect' && activeBook && !readerTarget && (
          <aside className="inspect-card" role="region" aria-label="Tổng quan cuốn sách">
            <span className="inspect-card__kicker">
              Tập {ROMANS[activeBookIndex] || activeBookIndex + 1} · {activeBook.decks.length} chương
              {activeBook.decks.some((d) => !d.external) ? ' · Có slide nội bộ' : ' · Liên kết Google Drive'}
            </span>
            <h2 className="inspect-card__title">{cleanBookTitle(activeBook.title)}</h2>
            <p className="inspect-card__overview">
              {stripMd(activeBook.summary?.overview) ||
                'Bộ tài liệu học tập được sắp xếp theo từng chương, kèm tóm tắt và tra cứu có trích dẫn trực tiếp.'}
            </p>

            {activeBook.decks.length > 0 && (
              <div className="inspect-card__chapters">
                <span className="inspect-card__sub">Nội dung chính</span>
                <ul>
                  {activeBook.decks.slice(0, 4).map((d, i) => (
                    <li key={d.id}>
                      <span>{i + 1}. {cleanDeckTitle(d.title)}</span>
                    </li>
                  ))}
                  {activeBook.decks.length > 4 && (
                    <li className="inspect-card__more">
                      và {activeBook.decks.length - 4} chương khác…
                    </li>
                  )}
                </ul>
              </div>
            )}

            <div className="inspect-card__actions">
              <button type="button" className="btn btn--secondary" onClick={handleReturnToShelf}>
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Đặt lại lên kệ</span>
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setBookPhase('reading')}
              >
                <BookOpenText size={16} aria-hidden="true" />
                <span>Chọn đọc</span>
              </button>
            </div>
          </aside>
        )}

        {/* Quiet hover tooltip caption for hovered 3D book, pop-up slide, or specimen frame */}
        {hoveredHint && !readerTarget && (
          <div className="hover-caption" role="status" aria-live="polite">
            <span className="hover-caption__label">{hoveredHint.label}</span>
            {hoveredHint.meta && <span className="hover-caption__meta">{hoveredHint.meta}</span>}
          </div>
        )}

        {/* Quiet bottom control dock */}
        {!readerTarget && !showIntro && bookPhase !== 'inspect' && bookPhase !== 'closing' && (
          <div className="desk-dock">
            {bookPhase === 'shelf' || !activeBook ? (
              <div className="desk-controls desk-controls--idle" role="region" aria-label="Điều khiển phòng học">
                <span className="desk-hint-text">
                  {books.length
                    ? 'Chọn sách trên kệ góc phải · Bấm cửa sổ đổi thời tiết'
                    : 'Đang bày phòng thí nghiệm và kệ sách…'}
                </span>

                <span className="dock-divider" aria-hidden="true" />

                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    setReaderTarget(null);
                    setSearchOpen(false);
                    setViewMode('2d');
                  }}
                >
                  <SquaresFour size={15} aria-hidden="true" />
                  <span>Chế độ 2D</span>
                </button>

                <button
                  type="button"
                  className={`btn btn--ghost btn--sm ${musicOn ? 'btn--active-pill' : ''}`}
                  onClick={toggleMusic}
                  aria-pressed={musicOn}
                  title={musicOn ? 'Tắt nhạc chill học bài' : 'Bật nhạc chill học bài'}
                >
                  {musicOn ? (
                    <MusicNotes size={15} aria-hidden="true" />
                  ) : (
                    <SpeakerSlash size={15} aria-hidden="true" />
                  )}
                  <span>Nhạc</span>
                </button>

                {weather === 'rain' && (
                  <button
                    type="button"
                    className={`btn btn--ghost btn--sm ${rainSoundOn ? 'btn--active-pill' : ''}`}
                    onClick={toggleRainSound}
                    aria-pressed={rainSoundOn}
                    title={rainSoundOn ? 'Tắt tiếng mưa rơi' : 'Bật tiếng mưa rơi'}
                  >
                    <CloudRain size={15} aria-hidden="true" />
                    <span>Mưa</span>
                  </button>
                )}

                <button
                  type="button"
                  className="icon-btn icon-btn--dock"
                  onClick={cycleLightMode}
                  title={`Ánh sáng: ${lightLabel} (bấm để đổi)`}
                  aria-label={`Đổi ánh sáng phòng lab, hiện tại ${lightLabel}`}
                >
                  {lightMode === 'auto' ? (
                    <Clock size={15} aria-hidden="true" />
                  ) : lightMode === 'day' ? (
                    <Sun size={15} aria-hidden="true" />
                  ) : (
                    <Moon size={15} aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  className="icon-btn icon-btn--dock"
                  onClick={() => setSearchOpen(true)}
                  title="Tìm kiếm trong 5 bộ sách"
                  aria-label="Mở tìm kiếm tài liệu"
                >
                  <MagnifyingGlass size={15} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="desk-controls" role="region" aria-label="Điều khiển cuốn sách đang mở">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleReturnToShelf}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Đặt lên kệ</span>
                </button>

                <span className="dock-divider" aria-hidden="true" />

                <div className="dock-flip">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={spreadIndex <= 0}
                    onClick={() => setSpreadIndex((p) => Math.max(0, p - 1))}
                    aria-label="Lật trang trước"
                  >
                    <CaretLeft size={16} aria-hidden="true" />
                    <span>Trước</span>
                  </button>

                  <label className="sr-only" htmlFor="chapter-select">
                    Chọn mục lục hoặc chương
                  </label>
                  <select
                    id="chapter-select"
                    className="select dock-select"
                    value={spreadIndex}
                    onChange={(e) => setSpreadIndex(Number(e.target.value))}
                  >
                    <option value={0}>Mục lục</option>
                    {activeBook.decks.map((d, i) => {
                      const title = cleanDeckTitle(d.title);
                      const short = title.length > 26 ? `${title.slice(0, 25)}…` : title;
                      return (
                        <option key={d.id} value={i + 1}>
                          {i + 1}. {short}
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={spreadIndex >= maxSpread}
                    onClick={() => setSpreadIndex((p) => Math.min(maxSpread, p + 1))}
                    aria-label="Lật trang sau"
                  >
                    <span>Sau</span>
                    <CaretRight size={16} aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setZoomed((z) => !z)}
                  title={zoomed ? 'Thu nhỏ sách (phím Z)' : 'Phóng to sách để đọc rõ (phím Z)'}
                >
                  {zoomed ? (
                    <>
                      <MagnifyingGlassMinus size={15} aria-hidden="true" />
                      <span>Thu nhỏ</span>
                    </>
                  ) : (
                    <>
                      <MagnifyingGlassPlus size={15} aria-hidden="true" />
                      <span>Phóng to</span>
                    </>
                  )}
                </button>

                {activeDeck ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => handleOpenDeck(activeDeck, 1)}
                  >
                    {activeDeck.external ? (
                      <>
                        <span>Mở trên Google Drive</span>
                        <ArrowSquareOut size={15} aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <BookOpenText size={15} aria-hidden="true" />
                        <span>Mở Slide</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={activeBook.decks.length === 0}
                    onClick={() => setSpreadIndex(1)}
                  >
                    <span>Bắt đầu Chương 1</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                )}

                <span className="dock-divider" aria-hidden="true" />

                <button
                  type="button"
                  className={`icon-btn icon-btn--dock ${musicOn ? 'btn--active-pill' : ''}`}
                  onClick={toggleMusic}
                  aria-pressed={musicOn}
                  title={musicOn ? 'Tắt nhạc chill học bài' : 'Bật nhạc chill học bài'}
                  aria-label={musicOn ? 'Tắt nhạc chill học bài' : 'Bật nhạc chill học bài'}
                >
                  {musicOn ? (
                    <MusicNotes size={15} aria-hidden="true" />
                  ) : (
                    <SpeakerSlash size={15} aria-hidden="true" />
                  )}
                </button>

                {weather === 'rain' && (
                  <button
                    type="button"
                    className={`icon-btn icon-btn--dock ${rainSoundOn ? 'btn--active-pill' : ''}`}
                    onClick={toggleRainSound}
                    aria-pressed={rainSoundOn}
                    title={rainSoundOn ? 'Tắt tiếng mưa rơi' : 'Bật tiếng mưa rơi'}
                    aria-label={rainSoundOn ? 'Tắt tiếng mưa rơi' : 'Bật tiếng mưa rơi'}
                  >
                    <CloudRain size={15} aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    setReaderTarget(null);
                    setSearchOpen(false);
                    setViewMode('2d');
                  }}
                  title="Chuyển sang chế độ Thư viện 2D"
                >
                  <SquaresFour size={15} aria-hidden="true" />
                  <span>2D</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating 3D Search Modal (replaces removed top taskbar search in 3D mode) */}
      {searchOpen && !readerTarget && (
        <div
          className="reader-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Tìm kiếm trong toàn bộ tài liệu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div className="search-modal-sheet">
            <div className="deadline-modal__head">
              <div className="deadline-modal__title-wrap">
                <MagnifyingGlass size={18} aria-hidden="true" />
                <h2>Tra cứu 5 bộ sách</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSearchOpen(false)}
                aria-label="Đóng tìm kiếm"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <form className="topbar-search search-modal-sheet__form" onSubmit={handleGlobalSearch}>
              <label className="sr-only" htmlFor="modal-search-input">
                Tìm kiếm trong toàn bộ tài liệu
              </label>
              <MagnifyingGlass size={16} className="topbar-search__icon" aria-hidden="true" />
              <input
                id="modal-search-input"
                className="topbar-search__input"
                autoFocus
                value={query}
                maxLength={300}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm khái niệm, vi khuẩn, virus hoặc đặt câu hỏi…"
              />
              {query && (
                <button
                  type="button"
                  className="icon-btn icon-btn--inline"
                  onClick={clearSearch}
                  aria-label="Xóa từ khóa"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
              <button type="submit" className="btn btn--primary btn--sm" disabled={searching}>
                {searching ? 'Đang tìm…' : 'Tra cứu'}
              </button>
            </form>

            {searchResultsBody}
          </div>
        </div>
      )}

      {/* Vintage Parchment Deadline Modal (triggered by clicking the 3D Wall Calendar) */}
      {deadlineModalOpen && (
        <div
          className="reader-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Cài đặt Deadline học tập"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeadlineModalOpen(false);
          }}
        >
          <form className="deadline-modal" onSubmit={saveDeadline}>
            <div className="deadline-modal__head">
              <div className="deadline-modal__title-wrap">
                <CalendarBlank size={18} aria-hidden="true" />
                <h2>Đặt Deadline trên lịch</h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDeadlineModalOpen(false)}
                aria-label="Đóng"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <label className="field">
              <span>Tên mục tiêu hoặc kỳ thi</span>
              <input
                className="input"
                value={draftTitle}
                maxLength={60}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Ví dụ: Thi giữa kỳ Vi sinh thú y"
              />
            </label>

            <label className="field">
              <span>Ngày hạn chót</span>
              <input
                className="input"
                type="date"
                required
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
              />
            </label>

            {draftDate && (
              <p className="deadline-preview">
                {(() => {
                  const d = computeDaysUntil(draftDate, now);
                  if (d === null) return '';
                  if (d > 0) return `Còn ${d} ngày nữa đến hạn`;
                  if (d === 0) return 'Hôm nay là hạn chót';
                  return `Đã qua hạn ${Math.abs(d)} ngày`;
                })()}
              </p>
            )}

            <div className="deadline-modal__actions">
              {deadline && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={clearDeadline}>
                  Xóa deadline
                </button>
              )}
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setDeadlineModalOpen(false)}
              >
                Hủy
              </button>
              <button type="submit" className="btn btn--primary btn--sm">
                Lưu lên lịch
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Vintage Parchment Slide Reader Modal floating over the 3D desk (GSAP morph from 3D pop-up) */}
      {readerTarget && (
        <div
          ref={readerBackdropRef}
          className="reader-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Cửa sổ đọc slide, tóm tắt và hỏi đáp"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeReader();
          }}
        >
          <div ref={readerModalRef} className="reader-modal">
            <Reader
              key={`${readerTarget.deckId}:${readerTarget.page}`}
              deckId={readerTarget.deckId}
              initialPage={readerTarget.page}
              books={books}
              modal
              onBack={closeReader}
              onSelectDeck={(deckId, page) => handleOpenPhoto(deckId, page)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
