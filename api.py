# api.py — chỉ đọc: không import, không tải file, không gọi LLM trên server
from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field

from core.embedder import get_embedder
from core.index import Corpus, build_context, extract_answer

DATA_DIR = Path(os.environ.get("DATA_DIR", Path(__file__).parent / "data"))
CORPUS = Corpus(DATA_DIR, embedder=get_embedder())  # nạp 1 lần lúc khởi động

app = FastAPI(title="Study Vault API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        o.strip()
        for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=500)

PER_IP = int(os.environ.get("RATE_LIMIT_PER_MIN", "20"))
GLOBAL = int(os.environ.get("RATE_LIMIT_GLOBAL_PER_MIN", "120"))
_HITS: dict[str, deque] = defaultdict(deque)


def _limit(request: Request) -> None:
    # Sau proxy của Render, IP người dùng nằm trong X-Forwarded-For.
    # Header này giả mạo được nên có thêm trần chung cho cả server.
    fwd = request.headers.get("x-forwarded-for", "")
    ip = fwd.split(",")[0].strip() or (request.client.host if request.client else "?")
    now = time.time()
    if len(_HITS) > 5000:
        _HITS.clear()
    for key, cap in (("*", GLOBAL), (ip, PER_IP)):
        q = _HITS[key]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= cap:
            raise HTTPException(429, "Quá nhiều yêu cầu, hãy thử lại sau 1 phút.")
        q.append(now)


class AskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=300)
    book_id: str | None = None
    deck_id: str | None = None


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "pages": len(CORPUS.pages),
        "semantic": CORPUS.vectors is not None,
        "min_cosine": CORPUS.min_cosine,
    }


@app.get("/api/books")
def books():
    """Các bộ sách, kèm tóm tắt bộ và danh sách bài."""
    return [
        {
            "id": b["id"],
            "title": b["title"],
            "summary": b["summary"],
            "decks": [
                {
                    "id": d["id"],
                    "title": d["title"],
                    "pages": d["pages"],
                    "external": bool(d.get("external")),
                    "pptx_url": d.get("pptx_url", ""),
                    "overview": ((d.get("summary") or {}).get("overview") or "")[:500],
                    "key_points": ((d.get("summary") or {}).get("key_points") or [])[:3],
                }
                for d in b["decks"]
            ],
        }
        for b in CORPUS.books
    ]


@app.get("/api/decks/{deck_id}")
def deck(deck_id: str):
    """Tóm tắt 1 bài và nội dung từng trang cho màn hình đọc."""
    if deck_id not in CORPUS.decks:
        raise HTTPException(404, "Không có bài này.")
    _, d = CORPUS.decks[deck_id]
    pages = [
        {k: p.get(k, "") for k in ("page", "title", "text", "needs_ocr", "visual")}
        for p in CORPUS.pages
        if p["deck_id"] == deck_id
    ]
    return {**d, "page_list": pages}


@app.post("/api/ask")
def ask(req: AskRequest, request: Request):
    _limit(request)
    hits = CORPUS.search(req.question, book_id=req.book_id, deck_id=req.deck_id)
    return {
        "found": bool(hits),
        "message": "" if hits else "Không tìm thấy thông tin liên quan trong tài liệu.",
        "citations": [
            {
                "label": CORPUS.label(p),
                "book_id": p["book_id"],
                "deck_id": p["deck_id"],
                "page": p["page"],
                "title": p["title"],
                "snippet": p["text"][:240],
                "score": s,
            }
            for p, s in hits
        ],
        "extracted_answer": extract_answer(CORPUS, hits, req.question),
        "context_for_client": build_context(CORPUS, hits, req.question),
    }
