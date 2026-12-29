# tools/vision.py — mô tả hình bằng model chạy trên máy bạn (Ollama), có lưu cache
#   Mặc định dùng gemma3:4b (không bật thinking mode).
#   Máy có GPU / Apple Silicon M-series / Colab nên đặt VISION_MODEL=gemma3:12b hoặc qwen2.5vl:7b.
from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import re
from pathlib import Path

import requests

PROMPT = (
    "Đây là một trang slide bài giảng khoa học/y sinh. Chỉ dựa vào những gì nhìn thấy rõ, trả về JSON gồm: "
    '"image_text": chữ nằm BÊN TRONG hình, sơ đồ, bảng dạng ảnh (chép nguyên văn, giữ đúng dấu (+)/(-), '
    "ký hiệu hóa học, tên loài và đơn vị); "
    '"description": mô tả ngắn gọn bằng tiếng Việt nội dung các hình, sơ đồ, mũi tên và quan hệ giữa chúng. '
    "Nếu chữ quá nhỏ hoặc không rõ thì ghi 'không nhìn rõ', tuyệt đối không tự suy đoán. "
    "Không có thì để chuỗi rỗng. Bỏ qua logo, URL chân trang và hình nền."
)

_THINK_TAG_RE = re.compile(r"<think>.*?</think>", re.S)
_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.I)


def _parse_response(msg: dict) -> dict[str, str]:
    """Bóc JSON từ phản hồi Ollama, loại bỏ thẻ <think> nếu có và phát hiện chế độ chỉ trả thinking."""
    content = str(msg.get("content") or "").strip()
    content = _THINK_TAG_RE.sub("", content).strip()
    if not content:
        if msg.get("thinking"):
            raise ValueError("thinking_only")
        raise ValueError("empty_content")
    cleaned = _FENCE_RE.sub("", content).strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    raw = json.loads(cleaned)
    return {k: str(raw.get(k) or "").strip() for k in ("image_text", "description")}


class LocalVision:
    def __init__(self, cache: Path):
        self.host = os.environ.get("OLLAMA_HOST_URL", "http://localhost:11434")
        self.model = os.environ.get("VISION_MODEL", "gemma3:4b")
        self.max_side = int(os.environ.get("VISION_MAX_SIDE", "1280"))
        self.max_tokens = int(os.environ.get("VISION_MAX_TOKENS", "512"))
        self.timeout = int(os.environ.get("VISION_TIMEOUT", "180"))
        self.cache = cache
        cache.mkdir(parents=True, exist_ok=True)

    def read(self, image) -> dict | None:
        """Trả None nếu trang này chưa đọc được; chạy lại sẽ làm tiếp."""
        rgb = image.convert("RGB")
        if max(rgb.size) > self.max_side:
            rgb = rgb.copy()
            rgb.thumbnail((self.max_side, self.max_side))
        buf = io.BytesIO()
        rgb.save(buf, "JPEG", quality=88)
        jpeg = buf.getvalue()
        key = hashlib.sha256(jpeg + self.model.encode() + PROMPT.encode()).hexdigest()
        path = self.cache / f"{key}.json"
        if path.exists():
            return json.loads(path.read_text(encoding="utf-8"))
        body = {
            "model": self.model,
            "stream": False,
            "think": False,
            "format": "json",
            "options": {"temperature": 0, "num_predict": self.max_tokens},
            "messages": [{"role": "user", "content": PROMPT,
                          "images": [base64.b64encode(jpeg).decode()]}],
        }
        try:
            r = requests.post(f"{self.host}/api/chat", json=body, timeout=self.timeout)
            r.raise_for_status()
            out = _parse_response(r.json()["message"])
        except (requests.ConnectionError, requests.HTTPError) as exc:
            raise SystemExit(f"Không gọi được Ollama ({exc}). Mở Ollama và chạy: ollama pull {self.model}")
        except ValueError as exc:
            if str(exc) == "thinking_only":
                print(
                    f"Chưa đọc được 1 trang: model {self.model} chỉ trả thinking (content rỗng). "
                    "Hãy dùng model không thinking như gemma3:4b / qwen2.5vl:7b."
                )
            else:
                print(f"Chưa đọc được 1 trang: {type(exc).__name__} ({exc})")
            return None
        except (requests.Timeout, KeyError, AttributeError) as exc:
            print(f"Chưa đọc được 1 trang: {type(exc).__name__}")
            return None
        path.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
        return out
