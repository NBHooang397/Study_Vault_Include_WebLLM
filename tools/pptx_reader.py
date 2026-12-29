# tools/pptx_reader.py — lấy hết chữ có cấu trúc trong PPTX (không cần AI)
from __future__ import annotations

import re
from collections import Counter
from pathlib import Path

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.oxml.ns import qn

from core.parser import normalize_vi_text


def _frame_lines(frame) -> list[str]:
    return [t for p in frame.paragraphs if (t := normalize_vi_text(p.text.replace("\v", "\n")))]


def _chart_lines(chart) -> list[str]:
    out = []
    if chart.has_title and chart.chart_title.has_text_frame:
        out += _frame_lines(chart.chart_title.text_frame)
    try:
        for plot in chart.plots:
            cats = [str(c) for c in plot.categories]
            for s in plot.series:
                pairs = ", ".join(f"{c}: {v}" for c, v in zip(cats, s.values))
                out.append(f"Biểu đồ {s.name}: {pairs}")
    except (ValueError, KeyError, IndexError, NotImplementedError):
        pass  # kiểu biểu đồ python-pptx chưa hỗ trợ: còn OCR và mô tả hình
    return out


def _walk(shapes, lines: list[str], alts: list[str]) -> bool:
    """Duyệt cả shape lồng trong group. Trả True nếu slide có nội dung dạng hình."""
    visual = False
    for shape in shapes:
        if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
            visual = _walk(shape.shapes, lines, alts) or visual
            continue
        for node in shape._element.iter(qn("p:cNvPr")):
            if descr := normalize_vi_text(node.get("descr", "")):
                if not _JUNK_ALT_RE.match(descr):
                    alts.append(descr)
            break
        if shape.has_text_frame:
            lines += _frame_lines(shape.text_frame)
        elif shape.has_table:
            for row in shape.table.rows:
                cells = [normalize_vi_text(c.text) for c in row.cells]
                lines.append(" | ".join(c for c in cells if c))
        elif shape.has_chart:
            lines += _chart_lines(shape.chart)
            visual = True
        else:
            visual = True  # ảnh, SmartArt, OLE, video, đường nối...
    return visual


def _smartart_lines(slide) -> list[str]:
    """Chữ trong SmartArt nằm ở phần dữ liệu riêng, shape.text không thấy."""
    from lxml import etree

    out = []
    for rel in slide.part.rels.values():
        if rel.reltype.endswith("/diagramData") and not rel.is_external:
            root = etree.fromstring(rel.target_part.blob)
            for p in root.iter(qn("a:p")):
                if text := normalize_vi_text("".join(t.text or "" for t in p.iter(qn("a:t")))):
                    out.append(text)
    return out


_URL_RE = re.compile(r"^(https?://|www\.)\S+$", re.I)
# Cắt riêng phần ghi nguồn ảnh của Office để giữ lại chú thích tiếng Việt viết cùng dòng
_CREDIT_PREFIX_RE = re.compile(
    r"^This Photo by\s+.+?\s+is\s+licensed\s+under\s+CC\s+BY(?:-[A-Z]{2})*(?:[\s.,;:-]+)?",
    re.I,
)
# Bỏ mảnh dòng ghi nguồn CC BY bị OCR ngắt thành nhiều dòng
_CREDIT_FRAG_RE = re.compile(
    r"^(?:this photo by\b.*|author is licensed under\b.*|(?:is\s+)?licensed\s+under\b.*|(?:under\s+)?cc\s+by(?:-[a-z]{2})*\.?)$",
    re.I,
)
_JUNK_ALT_RE = re.compile(r"^[\s,;.-]*(?:do ai tạo|ai[- ]generated)\.?$", re.I)


def clean_line(line: str) -> str:
    """Chuẩn hóa dòng, bỏ URL và phần ghi nguồn CC BY nhưng giữ chú thích tiếng Việt cùng dòng."""
    s = normalize_vi_text(line)
    if not s:
        return ""
    s = _CREDIT_PREFIX_RE.sub("", s).strip()
    if not s or "://" in s or _URL_RE.match(s) or _CREDIT_FRAG_RE.match(s):
        return ""
    return s


def repeated_lines(slides: list[list[str]]) -> set[str]:
    """URL và dòng lặp trên quá nửa số trang là chân trang, không phải nội dung."""
    count = Counter(l for lines in slides for l in set(lines))
    limit = max(len(slides) * 0.5, 3)
    return {l for l, n in count.items() if n > limit or _URL_RE.match(l)}


def read_pptx(path: Path) -> list[dict]:
    slides = []
    for slide in Presentation(str(path)).slides:
        lines: list[str] = []
        alts: list[str] = []
        visual = _walk(slide.shapes, lines, alts)
        lines += _smartart_lines(slide)
        title_shape = slide.shapes.title
        title = normalize_vi_text(title_shape.text_frame.text.replace("\v", "\n")) if title_shape is not None else ""
        cleaned_title = clean_line(" ".join(title.split()))
        cleaned_lines = [c for l in lines if (c := clean_line(l))]
        notes = ""
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None:
            notes = normalize_vi_text(slide.notes_slide.notes_text_frame.text)
        slides.append({
            "title": cleaned_title, "lines": cleaned_lines, "alts": alts,
            "notes": notes, "hidden": slide._element.get("show") == "0", "visual": visual,
        })
    return slides


def unhide_copy(src: Path, dest: Path) -> Path:
    """Bản sao đã bỏ cờ ẩn, để trang PDF khớp 1-1 với số slide."""
    if dest.exists() and dest.stat().st_mtime >= src.stat().st_mtime:
        return dest
    prs = Presentation(str(src))
    for slide in prs.slides:
        slide._element.attrib.pop("show", None)
    dest.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(dest))
    return dest
