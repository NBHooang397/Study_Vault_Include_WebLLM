# tools/summarize_llm.py — tạo tóm tắt tiếng Việt tự nhiên 1 lần trên máy quản trị
#   Hỗ trợ Gemini API (khuyên dùng, đặt GEMINI_API_KEY trong môi trường hoặc file .env)
#   hoặc Ollama cục bộ (mặc định gemma3:4b). Kết quả lưu cache tại cache/summaries/
#   và ghi trực tiếp vào data/corpus.json.gz (không đưa API key lên server).
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import requests

DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview"
DEFAULT_GEMINI_FALLBACK = "gemini-3.1-flash-lite"
DEFAULT_OLLAMA_MODEL = "gemma3:4b"

SYSTEM_PROMPT = (
    "Bạn là giảng viên đại học chuyên ngành Vi sinh vật và Thú y. "
    "Hãy tóm tắt nội dung bài giảng slide sau bằng tiếng Việt tự nhiên, mạch lạc, dễ hiểu cho sinh viên ôn thi.\n"
    "Quy tắc bắt buộc:\n"
    "1. CHỈ sử dụng thông tin có trong nội dung slide được cung cấp, tuyệt đối không bịa thêm.\n"
    "2. Giữ nguyên chính xác thuật ngữ khoa học, tên vi sinh vật (vd: E. coli, Staphylococcus, Bacillus...), "
    "phản ứng sinh hóa (+)/(-), số liệu và gắn trích dẫn [Slide X] tương ứng.\n"
    "3. Không sao chép thô dấu gạch đứng '|' từ bảng; hãy diễn đạt thành câu hoàn chỉnh.\n"
    "4. Trả về đúng một đối tượng JSON hợp lệ có cấu trúc:\n"
    "{\n"
    '  "overview": "Đoạn tổng quan 3-4 câu khái quát toàn bộ bài học, có gắn [Slide X].",\n'
    '  "key_points": ["Ý chính 1 ngắn gọn [Slide X]", "Ý chính 2 [Slide Y]"],\n'
    '  "section_summaries": [\n'
    '    {"range": "Slide 1–10", "heading": "Tên phần", "summary": "- Ý 1 [Slide X]\\n- Ý 2 [Slide Y]"}\n'
    "  ]\n"
    "}\n"
    "Mục key_points gồm 6–10 ý quan trọng nhất phủ đều từ đầu đến cuối bài. "
    "Mục section_summaries chia bài thành 2–6 phần logic theo tiến trình slide."
)

_THINK_RE = re.compile(r"<think>.*?</think>", re.S)
_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.I)


def load_dotenv(path: Path = Path(".env")) -> None:
    """Nạp biến môi trường từ file .env cục bộ nếu chưa có trong os.environ."""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


def parse_summary_json(text: str) -> dict:
    """Bóc và chuẩn hóa JSON tóm tắt trả về từ LLM."""
    cleaned = _THINK_RE.sub("", text or "").strip()
    cleaned = _FENCE_RE.sub("", cleaned).strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    raw = json.loads(cleaned)

    overview = str(raw.get("overview") or "").strip()
    key_points = [str(x).strip(" •-\t") for x in (raw.get("key_points") or []) if str(x).strip()]
    sections = []
    for sec in raw.get("section_summaries") or []:
        if not isinstance(sec, dict):
            continue
        rng = str(sec.get("range") or "").strip()
        heading = str(sec.get("heading") or "").strip()
        summary = sec.get("summary") or ""
        if isinstance(summary, list):
            summary = "\n".join(f"- {str(s).strip(' •-')}" for s in summary if str(s).strip())
        else:
            summary = str(summary).strip()
        if heading and summary:
            sections.append({"range": rng or "Slide", "heading": heading, "summary": summary})

    if not overview and key_points:
        overview = " ".join(key_points[:3])
    if not overview:
        raise ValueError("Phản hồi LLM thiếu nội dung tóm tắt.")
    return {"overview": overview, "key_points": key_points, "section_summaries": sections}


def _format_deck_text(deck_title: str, pages: list[dict], max_chars: int = 85000) -> str:
    blocks = [f"BÀI GIẢNG: {deck_title} ({len(pages)} trang)\n"]
    total = len(blocks[0])
    for p in pages:
        visual = f"\nMô tả hình: {p['visual']}" if p.get("visual") else ""
        block = f"[Slide {p['page']}] {p['title']}\n{p['text']}{visual}\n"
        if total + len(block) > max_chars:
            break
        blocks.append(block)
        total += len(block)
    return "\n".join(blocks)


def call_gemini(prompt_text: str, model: str, api_key: str, timeout: int = 120, fallback_model: str = "") -> dict:
    models_to_try = [model] + ([fallback_model] if fallback_model and fallback_model != model else [])
    last_err = None
    for m_idx, cur_model in enumerate(models_to_try):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{cur_model}:generateContent"
        body = {
            "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"role": "user", "parts": [{"text": prompt_text}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
            },
        }
        retries = 2 if m_idx == 0 and len(models_to_try) > 1 else 4
        for attempt in range(retries):
            try:
                r = requests.post(url, params={"key": api_key}, json=body, timeout=timeout)
            except (requests.Timeout, requests.ConnectionError) as exc:
                last_err = f"{type(exc).__name__}: {exc}"
                if attempt < retries - 1:
                    wait = 6 * (attempt + 1)
                    print(f"  [{cur_model} {type(exc).__name__}] chờ {wait}s…", flush=True)
                    time.sleep(wait)
                    continue
                if m_idx < len(models_to_try) - 1:
                    print(f"  [{cur_model} {type(exc).__name__}] chuyển sang dự phòng {models_to_try[m_idx + 1]}…", flush=True)
                    break
                raise RuntimeError(last_err) from exc
            if r.status_code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                wait = 6 * (attempt + 1)
                print(f"  [{cur_model} HTTP {r.status_code}] chờ {wait}s…", flush=True)
                time.sleep(wait)
                continue
            if r.status_code in (429, 500, 502, 503, 504) and m_idx < len(models_to_try) - 1:
                print(f"  [{cur_model} HTTP {r.status_code}] chuyển sang dự phòng {models_to_try[m_idx + 1]}…", flush=True)
                break
            if not r.ok:
                last_err = f"HTTP {r.status_code}: {r.text[:240]}"
                raise RuntimeError(last_err)
            data = r.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return parse_summary_json(text)
    raise RuntimeError(last_err or "Không gọi được Gemini API.")


def call_ollama(prompt_text: str, model: str, host: str, timeout: int = 240) -> dict:
    body = {
        "model": model,
        "stream": False,
        "think": False,
        "format": "json",
        "options": {"temperature": 0.1, "num_predict": 1400},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt_text},
        ],
    }
    r = requests.post(f"{host}/api/chat", json=body, timeout=timeout)
    r.raise_for_status()
    msg = r.json()["message"]
    content = str(msg.get("content") or "").strip()
    if not content and msg.get("thinking"):
        raise RuntimeError(f"Model {model} chỉ trả thinking (content rỗng). Hãy dùng gemma3:4b.")
    return parse_summary_json(content)


def summarize_one_deck(
    deck_title: str,
    pages: list[dict],
    *,
    provider: str,
    model: str,
    api_key: str,
    ollama_host: str,
    cache_dir: Path,
    force: bool = False,
) -> dict:
    # Giới hạn đầu vào nhỏ hơn cho Ollama cục bộ
    max_chars = 85000 if provider == "gemini" else 16000
    prompt_text = _format_deck_text(deck_title, pages, max_chars=max_chars)
    key = hashlib.sha256(f"{provider}:{model}:{SYSTEM_PROMPT}:{prompt_text}".encode()).hexdigest()
    cache_path = cache_dir / f"{key}.json"
    if cache_path.exists() and not force:
        return json.loads(cache_path.read_text(encoding="utf-8")), True

    if provider == "gemini":
        result = call_gemini(prompt_text, model, api_key, fallback_model=DEFAULT_GEMINI_FALLBACK)
    else:
        result = call_ollama(prompt_text, model, ollama_host)
    cache_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result, False


def main() -> None:
    load_dotenv()
    ap = argparse.ArgumentParser(description="Tạo tóm tắt AI tự nhiên lưu sẵn vào data/corpus.json.gz")
    ap.add_argument("--corpus", default="data/corpus.json.gz", help="Đường dẫn tới corpus.json.gz")
    ap.add_argument("--provider", choices=["auto", "gemini", "ollama"], default="auto")
    ap.add_argument("--model", help="Tên model (mặc định: gemini-2.5-flash hoặc gemma3:4b)")
    ap.add_argument("--only", help="Chỉ chạy bài có tiêu đề hoặc id chứa chuỗi này")
    ap.add_argument("--force", action="store_true", help="Bỏ qua cache và tóm tắt lại")
    ap.add_argument("--delay", type=float, default=1.0, help="Giây nghỉ giữa các bài khi gọi API (tránh 429)")
    a = ap.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    ollama_host = os.environ.get("OLLAMA_HOST_URL", "http://localhost:11434")
    provider = a.provider
    if provider == "auto":
        provider = "gemini" if api_key else "ollama"
    if provider == "gemini" and not api_key:
        sys.exit("Chưa có GEMINI_API_KEY. Hãy đặt vào file .env (GEMINI_API_KEY=...) hoặc dùng --provider ollama.")
    model = a.model or (DEFAULT_GEMINI_MODEL if provider == "gemini" else DEFAULT_OLLAMA_MODEL)

    corpus_path = Path(a.corpus)
    if not corpus_path.exists():
        sys.exit(f"Không tìm thấy {corpus_path}. Hãy chạy tools/ingest.py trước.")

    with gzip.open(corpus_path, "rt", encoding="utf-8") as fh:
        raw = json.load(fh)

    pages_by_deck: dict[str, list[dict]] = {}
    for p in raw["pages"]:
        pages_by_deck.setdefault(p["deck_id"], []).append(p)

    cache_dir = Path("cache/summaries")
    cache_dir.mkdir(parents=True, exist_ok=True)
    print(f"Đang tóm tắt bằng {provider} ({model})…")

    updated = 0
    for book in raw["books"]:
        book_points: list[str] = []
        for deck in book["decks"]:
            if deck.get("external"):
                continue
            pages = pages_by_deck.get(deck["id"], [])
            if not pages:
                continue
            if a.only and a.only.lower() not in deck["title"].lower() and a.only.lower() not in deck["id"].lower():
                if deck.get("summary") and deck["summary"].get("key_points"):
                    for pt in deck["summary"]["key_points"][:2]:
                        book_points.append(pt.replace("[Slide ", f"[{deck['title']} · Slide "))
                continue

            print(f"- {deck['id']}: {deck['title']} ({len(pages)} trang)…", end=" ", flush=True)
            res, from_cache = summarize_one_deck(
                deck["title"],
                pages,
                provider=provider,
                model=model,
                api_key=api_key,
                ollama_host=ollama_host,
                cache_dir=cache_dir,
                force=a.force,
            )
            prev = deck.get("summary") or {}
            deck["summary"] = {
                "lesson": deck["title"],
                "file_id": deck["id"],
                "file_name": prev.get("file_name", deck["id"]),
                "slide_count": len(pages),
                "needs_ocr_slides": [p["page"] for p in pages if p.get("needs_ocr")],
                "overview": res["overview"],
                "key_points": res["key_points"],
                "section_summaries": res["section_summaries"],
                "mode": "llm",
            }
            updated += 1
            tag = " [cache]" if from_cache else ""
            print(f"OK ({len(res['key_points'])} ý chính, {len(res['section_summaries'])} phần){tag}")
            for pt in res["key_points"][:2]:
                book_points.append(pt.replace("[Slide ", f"[{deck['title']} · Slide "))
            if provider == "gemini" and not from_cache and a.delay > 0:
                time.sleep(a.delay)

        local_count = sum(1 for d in book["decks"] if not d.get("external"))
        if local_count > 0 and book_points:
            book["summary"] = {
                "overview": f"Bộ '{book['title']}' gồm {local_count} bài. " + " ".join(book_points[:3]),
                "key_points": book_points[:10],
            }

    with gzip.open(corpus_path, "wt", encoding="utf-8") as fh:
        json.dump(raw, fh, ensure_ascii=False)
    print(f"\nHoàn tất: đã cập nhật tóm tắt AI cho {updated} bài vào {corpus_path}.")


if __name__ == "__main__":
    main()
