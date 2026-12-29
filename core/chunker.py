# core/chunker.py
from __future__ import annotations

import re

from core.schemas import Slide, SlideChunk

_SECTION_HEAD_RE = re.compile(
    r"^(?:chương|phần|mục|bài|chapter|section|[IVXLCDM]+\.|\d+\.)\s+",
    re.IGNORECASE,
)


def chunk_slides(
    slides: list[Slide],
    *,
    min_slides: int = 5,
    max_slides: int = 10,
    max_chars: int = 3800,
) -> list[SlideChunk]:
    """Gom slide thành các cụm cân đối theo tiêu đề mục và giới hạn ký tự."""
    usable = [s for s in slides if s.full_text()]
    if not usable:
        return []

    chunks: list[SlideChunk] = []
    buf: list[Slide] = []
    buf_chars = 0

    def flush() -> None:
        nonlocal buf, buf_chars
        if not buf:
            return
        body = "\n\n".join(f"[Slide {s.slide_no}] {s.full_text()}" for s in buf)
        chunks.append(
            SlideChunk(
                chunk_id=len(chunks) + 1,
                lesson=buf[0].lesson,
                slide_start=buf[0].slide_no,
                slide_end=buf[-1].slide_no,
                heading=buf[0].title,
                text=body,
            )
        )
        buf = []
        buf_chars = 0

    for slide in usable:
        s_text = slide.full_text()
        s_len = len(s_text) + 20
        is_new_section = bool(_SECTION_HEAD_RE.match(slide.title))

        should_split = buf and (
            len(buf) >= max_slides
            or buf_chars + s_len > max_chars
            or (is_new_section and len(buf) >= min_slides)
        )
        if should_split:
            flush()

        buf.append(slide)
        buf_chars += s_len

    flush()
    return chunks
