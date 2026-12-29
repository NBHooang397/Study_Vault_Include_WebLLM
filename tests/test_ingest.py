# tests/test_ingest.py
import gzip
import io
import json
import sys

import pytest
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE
from pptx.util import Inches

from tools import ingest, vision
from tools.convert import find_soffice
from tools.ocr import find_tesseract

pytestmark = pytest.mark.skipif(
    not (find_soffice() and find_tesseract()), reason="cần LibreOffice và Tesseract")


FONTS = (
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
    "DejaVuSans.ttf",
    "Arial.ttf",
)


def make_deck(path):
    img = Image.new("RGB", (1000, 250), "white")
    font = None
    for name in FONTS:
        try:
            font = ImageFont.truetype(name, 64)
            break
        except OSError:
            continue
    if font is None:
        font = ImageFont.load_default(size=64)
    ImageDraw.Draw(img).text((30, 80), "Vi khuẩn hình que", fill="black", font=font)
    pic = io.BytesIO()
    img.save(pic, "PNG")
    prs = Presentation()
    s = prs.slides.add_slide(prs.slide_layouts[5])
    s.shapes.title.text = "Chi Bacillus"
    s.shapes.add_picture(pic, Inches(1), Inches(2), width=Inches(8))
    group = s.shapes.add_group_shape()
    group.shapes.add_textbox(Inches(1), Inches(5), Inches(4), Inches(1)).text_frame.text = "Chữ trong nhóm"
    s.notes_slide.notes_text_frame.text = "Ghi nhớ bào tử"
    # Thêm slide hoàn toàn trống để kiểm tra ingest bỏ qua slide trống và đánh số liên tục
    prs.slides.add_slide(prs.slide_layouts[6])
    hidden = prs.slides.add_slide(prs.slide_layouts[5])
    hidden.shapes.title.text = "Slide ẩn"
    hidden._element.set("show", "0")
    data = CategoryChartData()
    data.categories = ["Gram dương"]
    data.add_series("Tỷ lệ", [70])
    hidden.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(1), Inches(2), Inches(6), Inches(4), data)
    prs.save(path)


def test_reads_all_text_and_pictures(tmp_path, monkeypatch):
    book = tmp_path / "materials" / "Bo 1"
    book.mkdir(parents=True)
    make_deck(book / "01 Chuong 1.pptx")

    class Reply:
        def raise_for_status(self): pass
        def json(self):
            return {"message": {"content": json.dumps(
                {"image_text": "", "description": "ảnh chữ trên nền trắng"})}}

    urls = []
    monkeypatch.setattr(vision.requests, "post", lambda url, **k: urls.append(url) or Reply())
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(sys, "argv", ["ingest", "--no-embed"])
    ingest.main()
    first = len(urls)
    ingest.main()  # lần 2 dùng cache
    assert len(urls) == first and all(u.startswith("http://localhost") for u in urls)

    with gzip.open(tmp_path / "data" / "corpus.json.gz", "rt", encoding="utf-8") as fh:
        pages = json.load(fh)["pages"]
    assert len(pages) == 2
    one, two = pages
    assert one["page"] == 1 and two["page"] == 2
    for needle in ["hình que", "Chữ trong nhóm", "Ghi nhớ bào tử"]:
        assert needle in one["text"]
    assert "Gram dương: 70" in two["text"] and two["title"] == "Slide ẩn"
    assert (tmp_path / "frontend/public/pages/b1-d01/2.webp").exists()

    monkeypatch.setattr(sys, "argv", ["ingest", "--no-embed", "--no-hidden", "--no-notes"])
    ingest.main()
    with gzip.open(tmp_path / "data" / "corpus.json.gz", "rt", encoding="utf-8") as fh:
        pages = json.load(fh)["pages"]
    assert len(pages) == 1 and "bào tử" not in pages[0]["text"]
