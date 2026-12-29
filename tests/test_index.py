import gzip
import json

import pytest

from core.index import Corpus, build_context, extract_answer

LONG = "Đạo hàm hàm hợp được tính theo quy tắc chuỗi. " * 40


@pytest.fixture
def corpus(tmp_path):
    deck = {"id": "b1-d01", "title": "Bài 1", "pages": 2, "summary": None}
    pages = [{"book_id": "b1", "deck_id": "b1-d01", "page": i, "title": t, "text": x, "needs_ocr": False}
             for i, (t, x) in enumerate([("Quy tắc chuỗi", LONG),
                                         ("Tích phân", "Tích phân từng phần cho tích hai hàm số.")], 1)]
    data = {"books": [{"id": "b1", "title": "Bộ 1", "summary": {}, "decks": [deck]}], "pages": pages}
    with gzip.open(tmp_path / "corpus.json.gz", "wt", encoding="utf-8") as fh:
        json.dump(data, fh)
    return Corpus(tmp_path)


def test_accented_and_unaccented(corpus):
    for q in ["đạo hàm hàm hợp tính thế nào", "dao ham ham hop tinh the nao"]:
        assert corpus.search(q)[0][0]["page"] == 1


def test_outside_source_and_wrong_book(corpus):
    assert corpus.search("cách nấu phở bò") == []
    assert corpus.search("đạo hàm hàm hợp", book_id="b2") == []


def test_context_uses_full_page_within_budget(corpus):
    ctx = build_context(corpus, corpus.search("đạo hàm hàm hợp"))
    assert 240 < len(ctx) and len(ctx.split()) <= 660


def test_context_finds_text_at_end_of_long_page(corpus):
    page = dict(corpus.pages[0], text="mở đầu " * 600 + "enzyme catalase dương tính")
    ctx = build_context(corpus, [(page, 1.0)], "enzyme catalase", max_words=200)
    assert "catalase" in ctx and len(ctx.split()) <= 230


def test_semantic_search_sees_every_passage(tmp_path, corpus):
    import numpy as np

    class Fake:
        def embed_query(self, q):
            return np.array([0.0, 1.0], dtype=np.float32)

    with gzip.open(tmp_path / "corpus.json.gz", "rt", encoding="utf-8") as fh:
        data = json.load(fh)
    with gzip.open(tmp_path / "corpus.json.gz", "wt", encoding="utf-8") as fh:
        json.dump(data, fh)
    np.save(tmp_path / "vectors.npy", np.array([[1, 0], [0, 1], [1, 0]], dtype=np.float32))
    np.save(tmp_path / "vector_pages.npy", np.array([0, 0, 1]))
    c = Corpus(tmp_path, embedder=Fake())
    c.min_cosine = 0.9
    assert c.search("câu không trùng chữ nào")[0][0]["page"] == 1


def test_extract_answer_fuzzy_and_prioritizes_keyword(corpus):
    page = dict(
        corpus.pages[0],
        title="Chi Erysipelothrix",
        text=(
            "Erysipelothrix là trực khuẩn Gram dương, không sinh nha bào và không di động. "
            "Vi khuẩn này gây bệnh đóng dấu ở lợn với triệu chứng xuất huyết và viêm da. "
            "Đây là câu mở đầu chung chung không liên quan."
        ),
    )
    items = extract_answer(corpus, [(page, 0.03)], "Erisipelothrix là gì", max_sentences=3)
    assert items and "Erysipelothrix" in items[0]["text"] and items[0]["page"] == 1
