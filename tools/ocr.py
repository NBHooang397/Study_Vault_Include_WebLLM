# tools/ocr.py — OCR cả trang đã dựng thành ảnh, chạy trên máy bạn
from __future__ import annotations

import os
import shutil
from pathlib import Path

from core.parser import normalize_vi_text

MIN_CONF = 40  # bỏ từ Tesseract không chắc (hay là nhiễu từ ảnh chụp)
CONDA_TESSERACT = "/opt/anaconda3/envs/study-ocr/bin/tesseract"


def find_tesseract() -> str | None:
    return (
        os.environ.get("TESSERACT_CMD")
        or shutil.which("tesseract")
        or (CONDA_TESSERACT if Path(CONDA_TESSERACT).exists() else None)
    )


def ocr_lines(image) -> list[str]:
    import pytesseract

    cmd = find_tesseract()
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd
    d = pytesseract.image_to_data(image, lang="vie+eng", output_type=pytesseract.Output.DICT)
    lines: dict[tuple, list[str]] = {}
    for i, word in enumerate(d["text"]):
        if word.strip() and float(d["conf"][i]) >= MIN_CONF:
            key = (d["block_num"][i], d["par_num"][i], d["line_num"][i])
            lines.setdefault(key, []).append(word.strip())
    return [normalize_vi_text(" ".join(w)) for w in lines.values() if len("".join(w)) >= 3]
