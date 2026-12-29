# tests/test_api.py
import gzip
import importlib
import json

from fastapi.testclient import TestClient


def test_endpoints_and_rate_limit(tmp_path, monkeypatch):
    page = {"book_id": "b1", "deck_id": "b1-d01", "page": 1, "title": "Quy tắc chuỗi",
            "text": "Đạo hàm hàm hợp.", "needs_ocr": False}
    deck = {"id": "b1-d01", "title": "Bài 1", "pages": 1, "summary": None}
    ext = {"id": "b1-ext01", "title": "Bài Drive", "pages": 0, "external": True,
           "pptx_url": "https://drive.google.com/file/d/abc/view", "summary": None}
    with gzip.open(tmp_path / "corpus.json.gz", "wt", encoding="utf-8") as fh:
        json.dump({"books": [{"id": "b1", "title": "Bộ 1", "summary": {}, "decks": [deck, ext]}],
                   "pages": [page]}, fh)
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    monkeypatch.setenv("EMBED_MODE", "bm25")
    monkeypatch.setenv("RATE_LIMIT_PER_MIN", "2")
    api = importlib.reload(importlib.import_module("api"))
    c = TestClient(api.app)
    health = c.get("/api/health").json()
    assert health["status"] == "ok" and health["pages"] == 1 and health["semantic"] is False
    decks = c.get("/api/books").json()[0]["decks"]
    assert decks[0]["id"] == "b1-d01" and decks[0]["external"] is False
    assert decks[1]["id"] == "b1-ext01" and decks[1]["external"] is True and decks[1]["pptx_url"].startswith("https://")
    assert c.get("/api/decks/b1-d01").json()["page_list"][0]["page"] == 1
    assert c.get("/api/decks/x").status_code == 404
    body = {"question": "đạo hàm hàm hợp"}
    assert c.post("/api/ask", json=body).json()["found"] is True
    c.post("/api/ask", json=body)
    assert c.post("/api/ask", json=body).status_code == 429
    assert c.post("/api/ask", json=body, headers={"x-forwarded-for": "9.9.9.9"}).status_code == 200
