# core/passages.py — chia trang dài thành đoạn để không phần nào bị cắt mất
from __future__ import annotations

import re

_LINE_SPLIT_RE = re.compile(r"\n+")
_PUNCT_SPLIT_RE = re.compile(r"([.!?…;])\s+")
_INITIAL_RE = re.compile(r"(?:^|[\s(\[/,])(?:[A-ZĐ]|\d+(?:\.\d+)*)$")
_ABBREV_RE = re.compile(
    r"(?:^|[\s(\[/,])(?:"
    r"sp|spp|subsp|var|ser|str|pv|bv|cv|cf|ca|al|vs|vd|tr|tp|gs|pgs|ts|ths|bs|gvcc|dr|mr|mrs|ms|prof|fig|no|vol|approx|etc|e\.g|i\.e|v\.v"
    r")$",
    re.IGNORECASE,
)


def _split_sentences(text: str) -> list[str]:
    """Tách câu an toàn, không cắt giữa tên loài viết tắt (E. coli, S. aureus, Bacillus spp., ...)."""
    out: list[str] = []
    for line in _LINE_SPLIT_RE.split(text):
        line = line.strip()
        if not line:
            continue
        parts = _PUNCT_SPLIT_RE.split(line)
        buf = parts[0]
        for i in range(1, len(parts), 2):
            punct = parts[i]
            nxt = parts[i + 1] if i + 1 < len(parts) else ""
            if punct == "." and nxt and (nxt[0].islower() or _INITIAL_RE.search(buf) or _ABBREV_RE.search(buf)):
                buf = f"{buf}. {nxt}"
            else:
                out.append(f"{buf}{punct}".strip())
                buf = nxt
        if buf.strip():
            out.append(buf.strip())
    return out


def split_words(text: str, size: int = 110, overlap: int = 20) -> list[str]:
    words = text.split()
    if not words:
        return [""]
    step = size - overlap
    return [" ".join(words[i : i + size]) for i in range(0, max(len(words) - overlap, 1), step)]
