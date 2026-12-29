# core/passages.py — chia trang dài thành đoạn để không phần nào bị cắt mất
from __future__ import annotations


def split_words(text: str, size: int = 110, overlap: int = 20) -> list[str]:
    words = text.split()
    if not words:
        return [""]
    step = size - overlap
    return [" ".join(words[i : i + size]) for i in range(0, max(len(words) - overlap, 1), step)]
