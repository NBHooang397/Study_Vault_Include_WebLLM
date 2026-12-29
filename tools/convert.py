# tools/convert.py — chuyển PPTX sang PDF bằng LibreOffice
from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

MAC = "/Applications/LibreOffice.app/Contents/MacOS/soffice"


def find_soffice() -> str | None:
    return os.environ.get("SOFFICE") or shutil.which("soffice") or (MAC if Path(MAC).exists() else None)


def to_pdf(pptx: Path, cache: Path) -> Path:
    exe = find_soffice()
    if not exe:
        raise SystemExit("Chưa có LibreOffice. macOS: brew install --cask libreoffice")
    out_dir = cache / pptx.parent.name
    pdf = out_dir / f"{pptx.stem}.pdf"
    if pdf.exists() and pdf.stat().st_mtime >= pptx.stat().st_mtime:
        return pdf
    out_dir.mkdir(parents=True, exist_ok=True)
    pdf.unlink(missing_ok=True)
    subprocess.run(
        [exe, "--headless", "--convert-to", "pdf", "--outdir", str(out_dir), str(pptx)],
        check=True,
        capture_output=True,
        timeout=300,
    )
    if not pdf.exists():
        raise SystemExit(f"Không chuyển được {pptx.name} sang PDF.")
    return pdf
