# core/index.py — nạp kho tài liệu dựng sẵn và tìm kiếm (server chỉ đọc)
from __future__ import annotations

import gzip
import json
import math
import os
import re
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
from rank_bm25 import BM25Okapi

from core.passages import split_words
from core.summarizer import _split_sentences

RRF_K = 60
MIN_COVERAGE = 0.6
_WORD_RE = re.compile(r"\w+")

STOPWORDS = frozenset(unicodedata.normalize("NFC", """
là gì của và các có cho với trong trên dưới được bị một những này đó kia thì mà ở để từ đến ra vào
khi nào sao thế như hay hoặc cũng đã đang sẽ rất hơn nhất về theo do vì nên nếu không chưa
bao nhiêu mấy ai đâu vậy ạ nhé hãy tôi em bạn mình giúp hỏi làm cách dùng việc cái con sự
giải thích trình bày nêu biết
what is the of and how why a an in on to
""").split())


def fold(text: str) -> str:
    """Bỏ dấu tiếng Việt: 'Đạo hàm' -> 'dao ham'."""
    d = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(c for c in d if not unicodedata.combining(c))


FOLDED_STOPWORDS = frozenset(fold(w) for w in STOPWORDS)


def tokens(text: str) -> list[str]:
    norm = unicodedata.normalize("NFC", text).lower()
    return [t for t in _WORD_RE.findall(norm) if len(t) >= 2 or t.isdigit()]


class _BM25(BM25Okapi):
    """IDF luôn dương (kiểu Lucene), dùng được cả khi kho rất nhỏ."""

    def _calc_idf(self, nd):
        for word, df in nd.items():
            self.idf[word] = math.log(1 + (self.corpus_size - df + 0.5) / (df + 0.5))


class _Lexical:
    def __init__(self, docs: list[list[str]]):
        self.n = len(docs)
        self.bm25 = _BM25(docs)
        self.sets = [set(d) for d in docs]
        self.pairs = [set(zip(d, d[1:])) for d in docs]

    def match(self, q: list[str], i: int) -> bool:
        """Trang i chứa đủ từ khóa VÀ ít nhất một cụm 2 từ của câu hỏi."""
        terms = set(q)
        if not terms:
            return False
        unseen = math.log(1 + (self.n + 0.5) / 0.5)
        w = {t: self.bm25.idf.get(t, unseen) for t in terms}
        if sum(v for t, v in w.items() if t in self.sets[i]) / sum(w.values()) < MIN_COVERAGE:
            return False
        qp = set(zip(q, q[1:]))
        return not qp or bool(qp & self.pairs[i])


class Corpus:
    def __init__(self, data_dir: Path | str, embedder=None):
        data_dir = Path(data_dir)
        with gzip.open(data_dir / "corpus.json.gz", "rt", encoding="utf-8") as fh:
            raw = json.load(fh)
        self.books: list[dict] = raw["books"]
        self.pages: list[dict] = raw["pages"]
        if not self.pages:
            raise ValueError("Kho tài liệu trống. Hãy chạy tools/ingest.py.")
        self.decks = {d["id"]: (b, d) for b in self.books for d in b["decks"]}

        full = [tokens(f'{p["title"]}\n{p["text"]}\n{p.get("visual", "")}') for p in self.pages]
        self.exact = _Lexical([[t for t in d if t not in STOPWORDS] for d in full])
        self.folded = _Lexical([[ft for t in d if (ft := fold(t)) not in FOLDED_STOPWORDS] for d in full])

        self.embedder = embedder
        self.vectors = None
        vec_path = data_dir / "vectors.npy"
        if embedder is not None and vec_path.exists():
            v = np.load(vec_path)
            self.owner = np.load(data_dir / "vector_pages.npy")  # vector thứ i thuộc trang nào
            if len(v) != len(self.owner) or set(self.owner.tolist()) != set(range(len(self.pages))):
                raise ValueError("vectors.npy không khớp corpus. Hãy chạy lại ingest.")
            self.vectors = v
        # Ngưỡng cosine do tools/evaluate.py đo; chưa đặt thì E5 chỉ dùng để xếp hạng
        env = os.environ.get("E5_MIN_COSINE", "").strip()
        self.min_cosine = float(env) if env else None

    def search(self, question: str, *, book_id: str | None = None,
               deck_id: str | None = None, top_k: int = 5) -> list[tuple[dict, float]]:
        allowed = [i for i, p in enumerate(self.pages)
                   if (not book_id or p["book_id"] == book_id)
                   and (not deck_id or p["deck_id"] == deck_id)]
        if not allowed:
            return []

        q = tokens(question)
        # Câu hỏi gõ không dấu thì so trên chỉ mục đã bỏ dấu
        if fold(question) == unicodedata.normalize("NFC", question).lower():
            index = self.folded
            q = [t for t in q if t not in FOLDED_STOPWORDS]
        else:
            index = self.exact
            q = [t for t in q if t not in STOPWORDS]

        bm = index.bm25.get_scores(q) if q else np.zeros(len(self.pages))
        cos = None
        if self.vectors is not None:
            # điểm của trang = điểm của đoạn khớp nhất trong trang
            cos = np.full(len(self.pages), -1.0, dtype=np.float32)
            np.maximum.at(cos, self.owner, self.vectors @ self.embedder.embed_query(question))

        found = any(index.match(q, i) for i in allowed)
        if not found and cos is not None and self.min_cosine is not None:
            found = max(cos[i] for i in allowed) >= self.min_cosine
        if not found:
            return []

        score: dict[int, float] = {}
        for rank, i in enumerate(sorted((i for i in allowed if bm[i] > 0), key=lambda i: -bm[i])):
            score[i] = 1 / (RRF_K + rank + 1)
        if cos is not None:
            for rank, i in enumerate(sorted(allowed, key=lambda i: -cos[i])):
                score[i] = score.get(i, 0) + 1 / (RRF_K + rank + 1)
        best = sorted(score, key=lambda i: -score[i])[:top_k]
        return [(self.pages[i], round(score[i], 5)) for i in best]

    def label(self, page: dict) -> str:
        book, deck = self.decks[page["deck_id"]]
        return f'[{book["title"]} · {deck["title"]} · Trang {page["page"]}]'


def build_context(corpus: Corpus, hits, question: str = "", max_words: int = 560) -> str:
    """Ngữ cảnh cho WebLLM: chọn các đoạn khớp câu hỏi ở BẤT KỲ vị trí nào trong trang."""
    hits = hits[:4]
    if not hits:
        return ""
    q = {fold(t) for t in tokens(question)} - FOLDED_STOPWORDS
    per_page = max_words // len(hits)
    blocks = []
    for p, _ in hits:
        visual = f'\nMô tả hình (AI): {p["visual"]}' if p.get("visual") else ""
        parts = split_words(f'{p["title"]}. {p["text"]}{visual}', size=80, overlap=10)
        order = sorted(range(len(parts)), key=lambda i: -len(q & {fold(t) for t in tokens(parts[i])}))
        chosen = sorted(order[: max(per_page // 80, 1)])
        words = " … ".join(parts[i] for i in chosen).split()[:per_page]
        blocks.append(f"{corpus.label(p)} {' '.join(words)}")
    return "\n".join(blocks)


def _fuzzy_term_score(q_terms: list[str], sent_tokens: list[str]) -> float:
    """Chấm điểm khớp từ khóa câu hỏi với câu, hỗ trợ gõ lệch 1-2 chữ ở thuật ngữ dài (vd: Erisipelothrix -> Erysipelothrix)."""
    if not q_terms or not sent_tokens:
        return 0.0
    sent_set = set(sent_tokens)
    score = 0.0
    for qt in q_terms:
        if qt in sent_set:
            score += 1.0
        elif len(qt) >= 5:
            best = max(
                (SequenceMatcher(None, qt, st).ratio() for st in sent_set if abs(len(st) - len(qt)) <= 2),
                default=0.0,
            )
            if best >= 0.8:
                score += 0.85 * best
    return score / len(q_terms)


def extract_answer(corpus: Corpus, hits, question: str, max_sentences: int = 6) -> list[dict]:
    """Trích nguyên văn các câu khớp câu hỏi nhất từ các slide tìm thấy (tức thì, không ảo giác)."""
    if not hits:
        return []
    q_terms = list(dict.fromkeys(t for t in (fold(w) for w in tokens(question)) if t not in FOLDED_STOPWORDS))
    q_folded = fold(question)
    asks_def = any(k in q_folded for k in ("la gi", "khai niem", "dac diem", "dinh nghia", "cau tao"))

    candidates: list[tuple[float, int, dict, str]] = []
    seen_norm: set[str] = set()
    heading_re = re.compile(r"^(?:[A-ZĐ]\.|[IVXLCDM]+\.|\d+(?:\.\d+)*\.?|chương\s+\d+)\s+", re.I)
    for rank, (p, hit_score) in enumerate(hits[:5]):
        for sent in _split_sentences(p["text"]):
            clean = sent.strip(" •-*–—\t")
            if len(clean) < 28 or len(clean) > 340 or clean.endswith("?"):
                continue
            letters = [ch for ch in clean if ch.isalpha()]
            if not letters or sum(ch.isupper() for ch in letters) / len(letters) > 0.65:
                continue
            key = fold(clean)
            if key in seen_norm:
                continue
            seen_norm.add(key)

            stoks = [fold(w) for w in tokens(clean) if fold(w) not in FOLDED_STOPWORDS]
            lex = _fuzzy_term_score(q_terms, stoks)
            # Ưu tiên câu có chứa từ khóa câu hỏi, ở slide hạng cao, và độ dài giàu thông tin
            rank_bonus = 0.35 / (rank + 1)
            def_bonus = 0.15 if (asks_def and any(c in key for c in ("la ", "thuoc ", "dac diem", "hinh ", "gram ", "gay "))) else 0.0
            len_bonus = 0.12 if 50 <= len(clean) <= 260 else 0.0
            heading_penalty = -0.35 if (heading_re.match(clean) and len(clean) < 95 and ":" not in clean) else 0.0
            table_penalty = -0.12 if clean.count("|") >= 2 else 0.0
            total = lex * 2.0 + rank_bonus + def_bonus + len_bonus + heading_penalty + table_penalty + hit_score
            candidates.append((total, rank, p, clean))

    candidates.sort(key=lambda item: -item[0])
    chosen: list[dict] = []
    per_page: dict[tuple[str, int], int] = {}
    for _, _, p, clean in candidates:
        pk = (p["deck_id"], p["page"])
        if per_page.get(pk, 0) >= 2:
            continue
        per_page[pk] = per_page.get(pk, 0) + 1
        chosen.append({
            "text": clean,
            "book_id": p["book_id"],
            "deck_id": p["deck_id"],
            "page": p["page"],
            "label": corpus.label(p),
        })
        if len(chosen) >= max_sentences:
            break
    return chosen
