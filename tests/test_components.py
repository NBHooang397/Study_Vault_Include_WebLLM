# tests/test_components.py
import pytest

from core.passages import split_words
from core.schemas import Chapter, Lesson, Slide
from core.summarizer import _split_sentences, summarize_chapter, summarize_lesson
from tools.pptx_reader import _JUNK_ALT_RE, clean_line
from tools.summarize_llm import load_dotenv, parse_summary_json
from tools.vision import _parse_response


def test_clean_line_preserves_vietnamese_caption_and_strips_ccby():
    line = "This Photo by Unknown Author is licensed under CC BY-SA: Sơ đồ cấu tạo tế bào vi khuẩn"
    assert clean_line(line) == "Sơ đồ cấu tạo tế bào vi khuẩn"
    assert clean_line("This Photo by Unknown Author is licensed under CC BY-NC") == ""
    assert clean_line("is licensed under CC BY-SA.") == ""
    assert clean_line("https://example.com/image.png") == ""
    assert clean_line("Xem thêm tại https://example.com") == ""


def test_junk_alt_filter():
    assert _JUNK_ALT_RE.match(", do AI tạo")
    assert _JUNK_ALT_RE.match("AI-generated.")
    assert not _JUNK_ALT_RE.match("Biểu đồ tăng trưởng vi khuẩn theo thời gian")


def test_vision_parse_response():
    msg = {
        "content": '<think>suy luận nháp</think>\n```json\n{"image_text": "Gram (+)", "description": "Hình nhuộm Gram tím"}\n```'
    }
    assert _parse_response(msg) == {"image_text": "Gram (+)", "description": "Hình nhuộm Gram tím"}

    with pytest.raises(ValueError, match="thinking_only"):
        _parse_response({"content": "", "thinking": "đang suy nghĩ..."})

    with pytest.raises(ValueError, match="empty_content"):
        _parse_response({"content": "   "})


def test_summarizer_real_newlines_and_labels():
    slides = [
        Slide(
            slide_no=1,
            title="Khái niệm đạo hàm",
            text="Đạo hàm đo tốc độ biến thiên tức thời của hàm số tại một điểm xác định.",
            lesson="Bài 1",
        ),
        Slide(
            slide_no=2,
            title="Quy tắc chuỗi",
            text="Đạo hàm hàm hợp bằng tích đạo hàm hàm ngoài và đạo hàm hàm trong. "
                 "Quy tắc chuỗi giúp tính đạo hàm của hàm số lồng nhau nhanh chóng và chính xác.",
            lesson="Bài 1",
        ),
    ]
    lesson = Lesson("Bài 1", "b1-d01", "Toán/01.pptx", slides)
    summary = summarize_lesson(lesson, top_n=4)
    assert summary.key_points
    assert any("[Slide " in p for p in summary.key_points)
    if summary.section_summaries:
        assert "\n" in summary.section_summaries[0]["summary"] or summary.section_summaries[0]["summary"].startswith("- ")
        assert "\\n" not in summary.section_summaries[0]["summary"]

    ch = summarize_chapter(Chapter("Giải tích", "b1", [lesson]))
    assert "Giải tích" in ch.overview
    assert any("Bài 1 · Slide " in p for p in ch.key_points)


def test_split_sentences_preserves_microbe_abbreviations():
    text = (
        "Escherichia coli (E. coli) là vi khuẩn Gram âm, hình que. "
        "Các loài như S. aureus, B. anthracis, Staph. aureus và Bacillus spp. thường gặp trong thú y. "
        "1. Phản ứng Catalase giúp phân biệt nhanh."
    )
    sents = _split_sentences(text)
    assert len(sents) == 3
    assert "(E. coli)" in sents[0]
    assert "S. aureus, B. anthracis, Staph. aureus và Bacillus spp." in sents[1]
    assert sents[2].startswith("1. Phản ứng Catalase")


def test_summarize_llm_parse_and_dotenv(tmp_path, monkeypatch):
    raw = (
        '<think>nháp</think>```json\n'
        '{"overview": "Tổng quan E. coli [Slide 2].", '
        '"key_points": ["- Ý 1 [Slide 2]", "Ý 2 [Slide 5]"], '
        '"section_summaries": [{"range": "Slide 1–5", "heading": "Đại cương", "summary": ["Ý A [Slide 1]", "Ý B [Slide 3]"]}]}\n'
        "```"
    )
    parsed = parse_summary_json(raw)
    assert parsed["overview"] == "Tổng quan E. coli [Slide 2]."
    assert parsed["key_points"] == ["Ý 1 [Slide 2]", "Ý 2 [Slide 5]"]
    assert parsed["section_summaries"][0]["summary"] == "- Ý A [Slide 1]\n- Ý B [Slide 3]"

    env_file = tmp_path / ".env"
    env_file.write_text('# comment\nTEST_SV_KEY="secret123"\n', encoding="utf-8")
    monkeypatch.delenv("TEST_SV_KEY", raising=False)
    load_dotenv(env_file)
    assert __import__("os").environ.get("TEST_SV_KEY") == "secret123"


def test_split_words_overlap_and_empty():
    assert split_words("") == [""]
    words = [f"w{i}" for i in range(150)]
    parts = split_words(" ".join(words), size=100, overlap=20)
    assert len(parts) == 2
    assert parts[0].split()[-20:] == parts[1].split()[:20]
