# core/summarizer.py — tóm tắt trích câu (TextRank), không gọi dịch vụ nào
from __future__ import annotations

import re

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from core.chunker import chunk_slides
from core.schemas import Chapter, Lesson, LessonSummary, Slide

_LINE_SPLIT_RE = re.compile(r"\n+")
_PUNCT_SPLIT_RE = re.compile(r"([.!?…;])\s+")
_INITIAL_RE = re.compile(r"(?:^|[\s(\[/,])(?:[A-ZĐ]|\d+(?:\.\d+)*)$")
_ABBREV_RE = re.compile(
    r"(?:^|[\s(\[/,])(?:"
    r"sp|spp|subsp|var|ser|str|pv|bv|cv|cf|ca|al|vs|vd|tr|tp|gs|pgs|ts|ths|bs|gvcc|dr|mr|mrs|ms|prof|fig|no|vol|approx|etc|e\.g|i\.e|v\.v"
    r")$",
    re.IGNORECASE,
)


def _split_sentences(text: str) -> list[str]:
    """Tách câu an toàn, không cắt giữa tên loài viết tắt (E. coli, S. aureus, Bacillus spp., ...)."""
    out: list[str] = []
    for line in _LINE_SPLIT_RE.split(text):
        line = line.strip()
        if not line:
            continue
        parts = _PUNCT_SPLIT_RE.split(line)
        buf = parts[0]
        for i in range(1, len(parts), 2):
            punct = parts[i]
            nxt = parts[i + 1] if i + 1 < len(parts) else ""
            if punct == "." and nxt and (nxt[0].islower() or _INITIAL_RE.search(buf) or _ABBREV_RE.search(buf)):
                buf = f"{buf}. {nxt}"
            else:
                out.append(f"{buf}{punct}".strip())
                buf = nxt
        if buf.strip():
            out.append(buf.strip())
    return out


# ---------------- TextRank trích xuất (không cần networkx / PyTorch) ----------------

def _split_sentences_with_slide(slides: list[Slide]) -> list[tuple[int, str]]:
    items: list[tuple[int, str]] = []
    seen: set[str] = set()
    for s in slides:
        for raw in _split_sentences(s.full_text()):
            sent = raw.strip(" •-*–—\t")
            if len(sent) < 28 or len(sent) > 280:
                continue
            key = sent.lower()
            if key in seen:
                continue
            seen.add(key)
            items.append((s.slide_no, sent))
    return items


def textrank_extract(slides: list[Slide], top_n: int = 6, damping: float = 0.85) -> list[str]:
    """Chấm điểm câu bằng TextRank trên ma trận TF-IDF Cosine, kèm [Slide X]."""
    sent_items = _split_sentences_with_slide(slides)
    if not sent_items:
        return []
    if len(sent_items) <= top_n:
        return [f"{txt} [Slide {no}]" for no, txt in sent_items]

    corpus = [txt for _, txt in sent_items]
    vec = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, max_features=4000)
    tfidf = vec.fit_transform(corpus)
    # Cosine similarity vì TfidfVectorizer đã chuẩn hóa L2
    sim = (tfidf * tfidf.T).toarray().astype(np.float32)
    np.fill_diagonal(sim, 0.0)

    row_sums = sim.sum(axis=1, keepdims=True)
    trans = np.divide(sim, row_sums, out=np.zeros_like(sim), where=row_sums > 0)

    n = len(sent_items)
    scores = np.full(n, 1.0 / n, dtype=np.float32)
    base = (1.0 - damping) / n
    for _ in range(30):
        new_scores = base + damping * (trans.T @ scores)
        if np.linalg.norm(new_scores - scores, ord=1) < 1e-5:
            break
        scores = new_scores

    top_idx = np.argsort(-scores)[:top_n]
    # Sắp xếp lại theo đúng thứ tự slide để dễ đọc mạch logic
    top_idx_sorted = sorted(int(i) for i in top_idx)
    return [f"{sent_items[i][1]} [Slide {sent_items[i][0]}]" for i in top_idx_sorted]


def summarize_lesson(lesson: Lesson, top_n: int = 7) -> LessonSummary:
    sections = []
    for ch in chunk_slides(lesson.slides):
        part = [s for s in lesson.slides if ch.slide_start <= s.slide_no <= ch.slide_end]
        if pts := textrank_extract(part, top_n=3):
            sections.append({"range": f"Slide {ch.slide_start}–{ch.slide_end}", "heading": ch.heading,
                             "summary": "\n".join(f"- {p}" for p in pts)})
    points = textrank_extract(lesson.slides, top_n=top_n)
    lesson.summary = LessonSummary(
        lesson=lesson.lesson, file_id=lesson.file_id, file_name=lesson.file_name,
        slide_count=len(lesson.slides),
        needs_ocr_slides=[s.slide_no for s in lesson.slides if s.needs_ocr],
        overview=" ".join(points[:3]) or "Chưa trích được nội dung.",
        key_points=points, section_summaries=sections,
    )
    return lesson.summary


def summarize_chapter(chapter: Chapter) -> Chapter:
    for lesson in chapter.lessons:
        summarize_lesson(lesson)
    chapter.key_points = [
        p.replace("[Slide ", f"[{l.lesson} · Slide ")
        for l in chapter.lessons for p in l.summary.key_points[:2]
    ][:10]
    chapter.overview = (f"Bộ '{chapter.chapter_name}' gồm {len(chapter.lessons)} bài. "
                        + " ".join(chapter.key_points[:3]))
    return chapter
