# tools/extract_slide_photos.py — trích xuất ảnh minh họa gốc từ PPTX làm khung ảnh trang trí trên bàn 3D
from __future__ import annotations

import gzip
import hashlib
import io
import json
import sys
import unicodedata
from collections import Counter
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

MAX_SIDE = 640
MIN_W = 180
MIN_H = 140
MAX_RATIO = 4.2
MIN_RATIO = 0.24
MAX_PER_DECK = 12
REPEATED_LOGO_THRESHOLD = 4
PARCHMENT_BG = (244, 236, 218)  # #f4ecda


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text or "").strip()


def _iter_pictures(shapes):
    for sh in shapes:
        if sh.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from _iter_pictures(sh.shapes)
        elif sh.shape_type == MSO_SHAPE_TYPE.PICTURE:
            yield sh


def _slide_has_content(slide) -> bool:
    """Giống ingest.py: bỏ qua slide hoàn toàn trống (không hình, không chữ, không ghi chú)."""
    if slide.shapes.title is not None and (slide.shapes.title.text_frame.text or "").strip():
        return True
    for sh in slide.shapes:
        if sh.shape_type in (MSO_SHAPE_TYPE.PICTURE, MSO_SHAPE_TYPE.GROUP, MSO_SHAPE_TYPE.CHART):
            return True
        if sh.has_text_frame and (sh.text_frame.text or "").strip():
            return True
        if sh.has_table:
            return True
        if sh.shape_type not in (MSO_SHAPE_TYPE.PLACEHOLDER,):
            return True
    if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None:
        if (slide.notes_slide.notes_text_frame.text or "").strip():
            return True
    return False


def _find_pptx(materials_dir: Path, book_title: str, deck_title: str) -> Path | None:
    target_book = nfc(book_title)
    target_deck = nfc(deck_title)

    book_dir = None
    for p in materials_dir.iterdir():
        if p.is_dir() and nfc(p.name) == target_book:
            book_dir = p
            break
    if book_dir is None:
        return None

    for f in book_dir.iterdir():
        if f.suffix.lower() == ".pptx" and not f.name.startswith("~") and nfc(f.stem) == target_deck:
            return f
    return None


def _to_rgb_parchment(img: Image.Image) -> Image.Image:
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        bg = Image.new("RGB", rgba.size, PARCHMENT_BG)
        bg.paste(rgba, mask=rgba.split()[3])
        return bg
    return img.convert("RGB")


def extract_all(
    corpus_path: Path = Path("data/corpus.json.gz"),
    materials_dir: Path = Path("materials"),
    out_dir: Path = Path("frontend/public/slide-photos"),
) -> dict:
    with gzip.open(corpus_path, "rt", encoding="utf-8") as fh:
        corpus = json.load(fh)

    page_titles: dict[tuple[str, int], str] = {
        (p["deck_id"], int(p["page"])): nfc(p.get("title") or "")
        for p in corpus.get("pages", [])
    }

    if out_dir.exists():
        # Dọn ảnh cũ để không sót file mồ côi
        for child in list(out_dir.iterdir()):
            if child.is_dir():
                for f in child.iterdir():
                    f.unlink(missing_ok=True)
                child.rmdir()
            else:
                child.unlink(missing_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    by_deck: dict[str, list[dict]] = {}
    by_book: dict[str, list[dict]] = {}
    total_saved = 0

    for book in corpus.get("books", []):
        book_id = book["id"]
        book_photos: list[dict] = []

        for deck in book.get("decks", []):
            if deck.get("external"):
                continue
            deck_id = deck["id"]
            deck_pages = int(deck.get("pages") or 0)
            pptx_path = _find_pptx(materials_dir, book["title"], deck["title"])
            if pptx_path is None:
                print(f"[skip] không tìm thấy file PPTX cho {deck_id}: {deck['title']}")
                continue

            prs = Presentation(str(pptx_path))

            # Đếm số slide chứa mỗi SHA-256 hash để lọc logo/banner lặp lại
            hash_slides: Counter[str] = Counter()
            slide_pics: list[tuple[int, list[tuple[str, bytes]]]] = []

            page_no = 0
            for slide in prs.slides:
                if _slide_has_content(slide):
                    page_no += 1
                mapped_page = min(max(page_no, 1), max(deck_pages, 1))
                seen_on_slide: set[str] = set()
                items: list[tuple[str, bytes]] = []
                for pic in _iter_pictures(slide.shapes):
                    try:
                        blob = pic.image.blob
                    except Exception:
                        continue
                    digest = hashlib.sha256(blob).hexdigest()
                    if digest not in seen_on_slide:
                        seen_on_slide.add(digest)
                        hash_slides[digest] += 1
                    items.append((digest, blob))
                if items:
                    slide_pics.append((mapped_page, items))

            deck_dir = out_dir / deck_id
            deck_photos: list[dict] = []
            used_hashes: set[str] = set()

            for mapped_page, items in slide_pics:
                if len(deck_photos) >= MAX_PER_DECK:
                    break
                for digest, blob in items:
                    if len(deck_photos) >= MAX_PER_DECK:
                        break
                    if digest in used_hashes or hash_slides[digest] >= REPEATED_LOGO_THRESHOLD:
                        continue
                    try:
                        with Image.open(io.BytesIO(blob)) as raw_im:
                            w, h = raw_im.size
                            if w < MIN_W or h < MIN_H:
                                continue
                            ratio = w / max(h, 1)
                            if ratio > MAX_RATIO or ratio < MIN_RATIO:
                                continue
                            rgb = _to_rgb_parchment(raw_im)
                            rgb.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
                            deck_dir.mkdir(parents=True, exist_ok=True)
                            idx = len(deck_photos) + 1
                            save_path = deck_dir / f"{idx}.webp"
                            rgb.save(save_path, "WEBP", quality=82, method=4)
                            used_hashes.add(digest)
                            entry = {
                                "url": f"/slide-photos/{deck_id}/{idx}.webp",
                                "deck_id": deck_id,
                                "book_id": book_id,
                                "page": mapped_page,
                                "title": page_titles.get((deck_id, mapped_page)) or nfc(deck["title"]),
                                "w": rgb.width,
                                "h": rgb.height,
                            }
                            deck_photos.append(entry)
                            total_saved += 1
                    except Exception:
                        continue

            if deck_photos:
                by_deck[deck_id] = deck_photos
                book_photos.extend(deck_photos[:4])
                print(f"[ok] {deck_id}: {len(deck_photos)} ảnh")

        if book_photos:
            by_book[book_id] = book_photos

    # Chọn tối đa 6 ảnh nổi bật đa dạng nhất từ các sách có ảnh (ưu tiên ảnh cân đối gần 4:3–16:9)
    featured: list[dict] = []
    book_ids = list(by_book.keys())
    cursor = {bid: 0 for bid in book_ids}
    used_decks: set[str] = set()
    # Vòng 1: mỗi chương khác nhau 1 ảnh, xen kẽ giữa các sách
    while len(featured) < 6 and book_ids:
        progressed = False
        for bid in book_ids:
            if len(featured) >= 6:
                break
            lst = by_book[bid]
            while cursor[bid] < len(lst):
                cand = lst[cursor[bid]]
                cursor[bid] += 1
                ratio = cand["w"] / max(cand["h"], 1)
                if ratio < 0.75 or ratio > 2.2:
                    continue
                if cand["deck_id"] not in used_decks or len(used_decks) >= 6:
                    featured.append(cand)
                    used_decks.add(cand["deck_id"])
                    progressed = True
                    break
        if not progressed:
            break

    if len(featured) < 3:
        for bid in book_ids:
            for cand in by_book[bid]:
                if cand not in featured:
                    featured.append(cand)
                if len(featured) >= 6:
                    break

    manifest = {"byDeck": by_deck, "byBook": by_book, "featured": featured}
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Xong: trích xuất {total_saved} ảnh từ {len(by_deck)} bài, featured={len(featured)} -> {manifest_path}")
    return manifest


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    extract_all(
        corpus_path=root / "data/corpus.json.gz",
        materials_dir=root / "materials",
        out_dir=root / "frontend/public/slide-photos",
    )
