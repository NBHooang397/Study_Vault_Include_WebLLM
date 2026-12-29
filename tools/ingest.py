# tools/ingest.py — chạy trên máy của bạn mỗi khi tài liệu thay đổi
#   materials/<Tên bộ sách>/<01 Tên bài>.pptx (hoặc .pdf)
#   materials/links.json (tùy chọn): {"<Tên bộ>/<tên file>": "link tải PPTX trên Drive"}
from __future__ import annotations

import argparse
import gzip
import io
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import fitz
import numpy as np
from PIL import Image

from core.embedder import E5OnnxEmbedder
from core.index import fold, tokens
from core.parser import normalize_vi_text, parse_pdf
from core.passages import split_words
from core.schemas import Chapter, Lesson
from core.summarizer import summarize_chapter
from tools.convert import to_pdf
from tools.ocr import ocr_lines
from tools.pptx_reader import clean_line, read_pptx, repeated_lines, unhide_copy
from tools.vision import LocalVision

VISION_MAX_WORDS = 35  # chỉ gọi Vision cho slide có hình nhưng ít hơn ngần này từ xác định


def _good_title(line: str) -> bool:
    """Loại hàng bảng, dòng quá dài hoặc gạch đầu dòng khi suy luận tiêu đề thay thế."""
    return bool(line) and " | " not in line and len(line) <= 90 and len(tokens(line)) >= 2 and not line.startswith(("-", "•", "*"))


def natural(p: Path):
    return [int(x) if x.isdigit() else x.lower() for x in re.split(r"(\d+)", p.name)]


def render(page, zoom: float) -> Image.Image:
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    return Image.open(io.BytesIO(pix.tobytes("png")))


def covered(line: str, seen: set[str]) -> bool:
    words = tokens(line)
    return not words or sum(fold(w) in seen for w in words) / len(words) >= 0.8


def merge(base: list[str], *sources: list[str]) -> list[str]:
    """Chỉ thêm những dòng mà nguồn đứng trước chưa có."""
    out = list(base)
    seen = {fold(w) for line in out for w in tokens(line)}
    for lines in sources:
        for line in lines:
            if not covered(line, seen):
                out.append(line)
                seen |= {fold(w) for w in tokens(line)}
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="materials")
    ap.add_argument("--out", default="data")
    ap.add_argument("--images", default="frontend/public/pages")
    ap.add_argument("--no-notes", action="store_true", help="không đưa ghi chú diễn giả lên web")
    ap.add_argument("--no-hidden", action="store_true", help="không đưa slide ẩn lên web")
    ap.add_argument("--no-ocr", action="store_true")
    ap.add_argument("--no-vision", action="store_true", help="không mô tả hình bằng Ollama")
    ap.add_argument("--vision-all", action="store_true", help="chạy Vision cho mọi slide có hình (mặc định chỉ chạy khi ít chữ)")
    ap.add_argument("--vision-max-words", type=int, default=VISION_MAX_WORDS, help="ngưỡng số từ để tự động gọi Vision")
    ap.add_argument("--only", help="chỉ xử lý bài có tên chứa chuỗi này (để chạy thử)")
    ap.add_argument("--no-embed", action="store_true", help="chỉ dùng BM25")
    a = ap.parse_args()

    # Nạp model trước để thiếu file thì dừng ngay, không âm thầm bỏ qua
    embedder = None if a.no_embed else E5OnnxEmbedder()
    cache = Path("cache")
    vision = None if a.no_vision else LocalVision(cache / "vision")
    links_file = Path(a.src) / "links.json"
    raw_links = json.loads(links_file.read_text(encoding="utf-8")) if links_file.exists() else {}
    links = {unicodedata.normalize("NFC", k): v for k, v in raw_links.items()}
    ext_file = Path(a.src) / "external.json"
    raw_ext = json.loads(ext_file.read_text(encoding="utf-8")) if ext_file.exists() else {}
    externals = {unicodedata.normalize("NFC", k): v for k, v in raw_ext.items() if isinstance(v, list)}
    pending = 0

    book_dirs = sorted((p for p in Path(a.src).iterdir() if p.is_dir()), key=natural)
    if not book_dirs:
        sys.exit(f"Không thấy thư mục bộ sách nào trong {a.src}/")
    images = Path(a.images)
    shutil.rmtree(images, ignore_errors=True)

    books, pages, warnings, report, review_items = [], [], [], [], []
    for bi, bdir in enumerate(book_dirs, 1):
        book_id = f"b{bi}"
        lessons = []
        files = sorted((f for f in bdir.iterdir()
                        if f.suffix.lower() in (".pptx", ".pdf") and not f.name.startswith("~")), key=natural)
        if len({f.stem for f in files}) != len(files):
            sys.exit(f"{bdir.name}: có file trùng tên (.pptx và .pdf), chỉ giữ một.")
        for di, src in enumerate(files, 1):
            if a.only and a.only not in src.name:
                continue
            deck_id = f"{book_id}-d{di:02d}"
            if src.suffix.lower() == ".pptx":
                native = read_pptx(src)
                full = unhide_copy(src, cache / "unhidden" / bdir.name / src.name)
                pdf = to_pdf(full, cache / "pdf")
            else:
                native, pdf = None, src
            parsed = parse_pdf(pdf, lesson=src.stem)
            if native is not None and len(native) != len(parsed):
                sys.exit(f"{src.name}: {len(native)} slide nhưng PDF có {len(parsed)} trang.")
            boiler = repeated_lines([s.text.splitlines() for s in parsed])
            out_dir = images / deck_id
            out_dir.mkdir(parents=True)
            slides = []
            with fitz.open(pdf) as doc:
                for i, (s, page) in enumerate(zip(parsed, doc)):
                    n = native[i] if native else None
                    if n and n["hidden"] and a.no_hidden:
                        continue
                    own = [c for l in n["lines"] if l not in boiler and (c := clean_line(l))] if n else []
                    pdf_lines = [c for l in s.text.splitlines() if l not in boiler and (c := clean_line(l))]
                    first = next((l for l in own if _good_title(l)), "")
                    cleaned_pdf_title = clean_line(s.title) if s.title not in boiler else ""
                    pdf_title = cleaned_pdf_title if _good_title(cleaned_pdf_title) else ""
                    raw_title = (n and n["title"]) or (first if n else pdf_title)
                    # PPTX: chỉ xét hình nằm trên slide, bỏ qua hình nền của mẫu
                    has_visual = n["visual"] if n else bool(page.get_images() or page.get_drawings())
                    notes_text = n["notes"] if (n and n["notes"] and not a.no_notes) else ""
                    alts = list(n["alts"]) if n else []
                    # Bỏ qua slide hoàn toàn trống (không hình, không chữ, không ghi chú)
                    if not has_visual and not raw_title and not own and not pdf_lines and not alts and not notes_text:
                        continue
                    number = len(slides) + 1
                    title = raw_title or f"Trang {number}"
                    own_body = [l for l in own if l != title]
                    base = [title, *own_body]
                    img = render(page, 1280 / page.rect.width)
                    img.save(out_dir / f"{number}.webp", quality=70)
                    big = render(page, 2400 / page.rect.width) if (has_visual and not a.no_ocr) else None
                    ocr_text = [c for l in ocr_lines(big) if l not in boiler and (c := clean_line(l))] if big else []
                    # Chỉ gộp dữ liệu xác định (PPTX/PDF/OCR) vào text & tóm tắt để ảo giác AI không lọt vào overview
                    lines = merge(base, pdf_lines, ocr_text)
                    body = lines[1:]
                    if notes_text:
                        body.append(f"Ghi chú diễn giả: {notes_text}")
                    body_text = normalize_vi_text("\n".join(body))
                    word_count = len(tokens(body_text))
                    low_text_visual = has_visual and word_count < a.vision_max_words
                    desc, extra_img_text = "", []
                    if vision and has_visual and (a.vision_all or low_text_visual):
                        seen = vision.read(img)  # gửi ảnh 1280px thay vì 2400px
                        if seen is None:
                            pending += 1
                        else:
                            desc = seen["description"]
                            seen_words = {fold(w) for l in [title, *body] for w in tokens(l)}
                            for raw in seen["image_text"].splitlines():
                                cleaned = clean_line(raw)
                                if cleaned and not covered(cleaned, seen_words):
                                    extra_img_text.append(cleaned)
                                    seen_words |= {fold(w) for w in tokens(cleaned)}
                    ai_parts = []
                    if desc:
                        ai_parts.append(desc)
                    if extra_img_text:
                        ai_parts.append("Chữ trong hình (AI): " + " | ".join(extra_img_text))
                    ai_generated = bool(ai_parts)
                    visual = " ".join(dict.fromkeys([*alts, *ai_parts])).strip()
                    s.slide_no, s.title, s.text = number, title, body_text
                    s.needs_ocr = has_visual and len(s.text) < 25 and not visual
                    if s.needs_ocr:
                        warnings.append(f"{src.name}: trang {number} có hình nhưng chưa đọc được gì")
                    status = ""
                    if ai_generated:
                        status = "duyệt AI"
                    elif s.needs_ocr:
                        status = "thiếu nội dung"
                    elif low_text_visual and not vision:
                        status = "gọi Vision"
                    if status:
                        preview = (visual or body_text)[:120].replace("\n", " ").replace("|", "/")
                        review_items.append(f"| {deck_id} | {number} | {title.replace('|', '/')} | {status} | {preview} |")
                    slides.append(s)
                    report.append(f'| {deck_id} | {number} | {word_count} | {len(ocr_text)} | '
                                  f'{"có" if has_visual else ""} | {"có" if visual else ""} | {status} |')
                    pages.append({"book_id": book_id, "deck_id": deck_id, "page": number,
                                  "title": s.title, "text": s.text, "needs_ocr": s.needs_ocr,
                                  "visual": visual})
            lessons.append(Lesson(src.stem, deck_id, f"{bdir.name}/{src.name}", slides))
            print(f"{deck_id}: {src.name} ({len(slides)} trang)")

        chapter = Chapter(bdir.name, book_id, lessons)
        summarize_chapter(chapter)
        local_decks = [
            {
                "id": l.file_id,
                "title": l.lesson,
                "pages": len(l.slides),
                "pptx_url": links.get(unicodedata.normalize("NFC", l.file_name), ""),
                "external": False,
                "summary": l.summary.to_dict() if l.summary else None,
            }
            for l in lessons
        ]
        ext_entries = externals.get(unicodedata.normalize("NFC", bdir.name), [])
        ext_decks = []
        for ei, item in enumerate(ext_entries, 1):
            if not isinstance(item, dict):
                continue
            title = str(item.get("title") or "").strip()
            url = str(item.get("url") or "").strip()
            if title and url:
                ext_decks.append({
                    "id": f"{book_id}-ext{ei:02d}",
                    "title": title,
                    "pages": 0,
                    "pptx_url": url,
                    "external": True,
                    "summary": None,
                })
        overview = chapter.overview
        if not local_decks and ext_decks:
            overview = f"Bộ '{bdir.name}' gồm {len(ext_decks)} bài xem trực tiếp trên Google Drive."
        books.append({
            "id": book_id,
            "title": bdir.name,
            "summary": {"overview": overview, "key_points": chapter.key_points},
            "decks": [*local_decks, *ext_decks],
        })

    if not pages:
        sys.exit("Không đọc được trang nào. Kiểm tra lại thư mục tài liệu.")
    out = Path(a.out)
    out.mkdir(exist_ok=True)
    with gzip.open(out / "corpus.json.gz", "wt", encoding="utf-8") as fh:
        json.dump({"books": books, "pages": pages}, fh, ensure_ascii=False)
    (out / "vectors.npy").unlink(missing_ok=True)
    (out / "vector_pages.npy").unlink(missing_ok=True)
    if embedder:
        passages, owner = [], []
        for i, p in enumerate(pages):
            for part in split_words(f'{p["text"]}\n{p["visual"]}'):
                passages.append(f'{p["title"][:150]}\n{part}')
                owner.append(i)
        np.save(out / "vectors.npy", embedder.embed_passages(passages))
        np.save(out / "vector_pages.npy", np.array(owner))
    report_md = (
        "| Bài | Trang | Số từ | Dòng OCR | Có hình | Có mô tả | Cần duyệt |\n"
        "|---|---|---|---|---|---|---|\n"
        + "\n".join(report)
    )
    if review_items:
        report_md += (
            "\n\n## Danh sách trang cần người duyệt trước khi công bố\n\n"
            "| Bài | Trang | Tiêu đề | Lý do | Nội dung trích xem trước |\n"
            "|---|---|---|---|---|\n"
            + "\n".join(review_items)
        )
    (out / "report.md").write_text(report_md, encoding="utf-8")

    size = sum(f.stat().st_size for f in images.rglob("*.webp")) / 1e6
    print(f"\nXong: {len(books)} bộ, {len(pages)} trang. Ảnh trang: {size:.1f} MB.")
    for w in warnings:
        print("CẢNH BÁO:", w)
    if pending:
        print(f"Còn {pending} trang chưa đọc hình. Chạy lại lệnh này để làm tiếp.")


if __name__ == "__main__":
    main()
