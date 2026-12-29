# core/parser.py
from __future__ import annotations

import re
import unicodedata
from pathlib import Path

from core.schemas import Slide

MIN_TEXT_LEN_FOR_NO_OCR = 25
_MULTI_SPACE_RE = re.compile(r"[ \t]+")
_MULTI_NL_RE = re.compile(r"\n{3,}")


def normalize_vi_text(text: str) -> str:
    """Chuẩn hóa Unicode NFC cho tiếng Việt và dọn khoảng trắng thừa."""
    if not text:
        return ""
    nfc = unicodedata.normalize("NFC", text)
    nfc = nfc.replace("\r\n", "\n").replace("\r", "\n")
    # Xóa ký tự điều khiển ẩn nhưng giữ xuống dòng và tab
    nfc = "".join(ch for ch in nfc if ch in ("\n", "\t") or ord(ch) >= 32)
    lines = [_MULTI_SPACE_RE.sub(" ", line).strip() for line in nfc.split("\n")]
    joined = "\n".join(lines)
    return _MULTI_NL_RE.sub("\n\n", joined).strip()


def _detect_pdf_title(page) -> tuple[str, list[str]]:
    """Tìm tiêu đề PDF dựa trên font size lớn nhất ở 45% phía trên trang."""
    page_h = page.rect.height or 1.0
    data = page.get_text("dict")
    candidates: list[tuple[float, float, str]] = []  # (font_size, y0, line_text)
    all_lines: list[str] = []

    for block in data.get("blocks", []):
        if block.get("type") != 0:  # chỉ xét block văn bản
            continue
        for line in block.get("lines", []):
            spans = line.get("spans", [])
            if not spans:
                continue
            raw = "".join(s.get("text", "") for s in spans).strip()
            if not raw:
                continue
            clean = normalize_vi_text(raw)
            if not clean:
                continue
            max_sz = max(float(s.get("size", 0.0)) for s in spans)
            y0 = float(line.get("bbox", [0, 0, 0, 0])[1])
            all_lines.append(clean)
            if y0 <= page_h * 0.45 and len(clean) <= 140:
                candidates.append((max_sz, y0, clean))

    if candidates:
        # Ưu tiên chữ lớn nhất, nếu bằng nhau lấy dòng nằm trên cùng
        candidates.sort(key=lambda item: (-item[0], item[1]))
        title = candidates[0][2]
    elif all_lines:
        title = all_lines[0][:120]
    else:
        title = ""

    return title, all_lines


def parse_pdf(path: Path, lesson: str = "Bài 1") -> list[Slide]:
    """Đọc từng trang PDF thành danh sách Slide."""
    import fitz  # pymupdf — lazy import giúp khởi động nhanh

    slides: list[Slide] = []
    with fitz.open(str(path)) as doc:
        for i, page in enumerate(doc, start=1):
            title, lines = _detect_pdf_title(page)
            # Bỏ dòng tiêu đề lặp lại ở thân trang để tránh nhiễu khi tóm tắt
            body_lines = [ln for ln in lines if ln != title] if title else lines
            body = normalize_vi_text("\n".join(body_lines))
            full_len = len((title + " " + body).strip())
            has_images = len(page.get_images(full=False)) > 0
            needs_ocr = full_len < MIN_TEXT_LEN_FOR_NO_OCR and has_images

            slides.append(
                Slide(
                    slide_no=i,
                    title=title or f"Trang {i}",
                    text=body,
                    lesson=lesson,
                    needs_ocr=needs_ocr,
                )
            )
    return slides


def _extract_shape_text(shape) -> list[str]:
    lines: list[str] = []
    if getattr(shape, "has_text_frame", False):
        for para in shape.text_frame.paragraphs:
            txt = normalize_vi_text(para.text)
            if txt:
                lines.append(txt)
    if getattr(shape, "has_table", False):
        for row in shape.table.rows:
            cells = [normalize_vi_text(c.text) for c in row.cells]
            row_txt = " | ".join(c for c in cells if c)
            if row_txt:
                lines.append(row_txt)
    return lines


def parse_pptx(path: Path, lesson: str = "Bài 1") -> list[Slide]:
    """Đọc từng slide PPTX (kèm tiêu đề, bảng và ghi chú diễn giả)."""
    from pptx import Presentation

    prs = Presentation(str(path))
    slides: list[Slide] = []

    for i, slide in enumerate(prs.slides, start=1):
        title = ""
        title_shape = getattr(slide.shapes, "title", None)
        if title_shape is not None and getattr(title_shape, "has_text_frame", False):
            title = normalize_vi_text(title_shape.text_frame.text)

        body_lines: list[str] = []
        has_picture = False
        for shape in slide.shapes:
            if title_shape is not None and shape == title_shape:
                continue
            if getattr(shape, "shape_type", None) == 13:  # MSO_SHAPE_TYPE.PICTURE
                has_picture = True
            body_lines.extend(_extract_shape_text(shape))

        notes = ""
        if getattr(slide, "has_notes_slide", False):
            nf = slide.notes_slide.notes_text_frame
            if nf is not None:
                notes = normalize_vi_text(nf.text)

        body = normalize_vi_text("\n".join(body_lines))
        full_len = len((title + " " + body + " " + notes).strip())
        needs_ocr = full_len < MIN_TEXT_LEN_FOR_NO_OCR and has_picture

        slides.append(
            Slide(
                slide_no=i,
                title=title or f"Slide {i}",
                text=body,
                lesson=lesson,
                needs_ocr=needs_ocr,
                notes=notes,
            )
        )
    return slides


def parse_document(path: Path, ext: str, lesson: str = "Bài 1") -> list[Slide]:
    """Hàm điều phối đọc file theo phần mở rộng."""
    norm_ext = ext.lower()
    if norm_ext == ".pdf":
        return parse_pdf(path, lesson=lesson)
    if norm_ext == ".pptx":
        return parse_pptx(path, lesson=lesson)
    raise ValueError(f"Định dạng chưa hỗ trợ: {ext}. Chỉ hỗ trợ .pdf và .pptx.")
