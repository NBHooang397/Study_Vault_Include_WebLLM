# Study Vault AI — Web Tài liệu Học tập dùng chung

Kho tài liệu học tập dùng chung hỗ trợ **tóm tắt trích xuất (TextRank)**, **tìm kiếm lai BM25 + E5 ONNX** và **hỏi đáp/tóm tắt AI có trích dẫn ngay trên trình duyệt (WebLLM)**. Không gọi bất kỳ API AI trả phí bên ngoài nào.

## Cấu trúc dự án

```text
study-vault-ai/
├── materials/            # Đặt tài liệu gốc: materials/<Tên bộ sách>/<01 Tên bài>.pptx (hoặc .pdf)
├── core/                 # schemas, parser, chunker, summarizer, passages, embedder, index
├── tools/                # ingest, convert, pptx_reader, ocr, vision, evaluate, make_sample_materials
├── eval/questions.jsonl  # Bộ câu hỏi đánh giá chất lượng tìm kiếm
├── data/                 # Dữ liệu chỉ mục sinh bởi ingest (corpus.json.gz, vectors.npy, report.md)
├── tests/                # Bộ kiểm thử pytest (unit + integration + API)
├── design-system/        # Hệ thống thiết kế giao diện (ui-ux-pro-max)
├── api.py                # FastAPI chỉ đọc (chỉ tìm kiếm, không gọi LLM trên server)
├── Dockerfile            # Triển khai Render Free
├── render.yaml           # Cấu hình Render Blueprint
└── frontend/             # Giao diện React + Vite + WebLLM + Phosphor Icons
```

## 1. Cài đặt môi trường & chạy local

### Backend & Ingest (Python 3.12)

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install --only-binary=:all: pymupdf
pip install -r requirements-ingest.txt
```

> Lưu ý **macOS Intel (`x86_64`)**: `tools/ocr.py` tự động tìm `tesseract` trong `PATH` hoặc `/opt/anaconda3/envs/study-ocr/bin/tesseract` (cũng có thể ghi đè qua biến môi trường `TESSERACT_CMD`). `tools/convert.py` tự động tìm LibreOffice (`SOFFICE`, `PATH`, hoặc `/Applications/LibreOffice.app/Contents/MacOS/soffice`).

### Tải model E5 ONNX INT8

```bash
mkdir -p models/e5-small-int8
BASE=https://huggingface.co/intfloat/multilingual-e5-small/resolve/614241f622f53c4eeff9890bdc4f31cfecc418b3
curl -fL "$BASE/onnx/model_qint8_avx512_vnni.onnx" -o models/e5-small-int8/model_qint8_avx512_vnni.onnx
curl -fL "$BASE/tokenizer.json" -o models/e5-small-int8/tokenizer.json
```

### Chạy dữ liệu mẫu hoặc tài liệu thật

```bash
# (Tùy chọn) Sinh lại bộ tài liệu mẫu để thử nghiệm
python tools/make_sample_materials.py

# Xử lý tài liệu (thêm --no-vision nếu chưa bật Ollama)
python tools/ingest.py --no-vision

# (Khuyên dùng) Tạo tóm tắt AI tiếng Việt tự nhiên lưu sẵn vào data/corpus.json.gz
# Cách A — Dùng Gemini API (đặt GEMINI_API_KEY=... trong file .env cục bộ, không commit .env):
python tools/summarize_llm.py --provider gemini
# Cách B — Dùng Ollama cục bộ (100% offline):
python tools/summarize_llm.py --provider ollama

# Chạy toàn bộ kiểm thử
pytest -q

# Đo chất lượng tìm kiếm và chọn ngưỡng E5_MIN_COSINE
python tools/evaluate.py

# Khởi động API
uvicorn api:app --reload --port 8000
```

### Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173
npm run build    # Kiểm tra đóng gói production
```

## 2. Thay bộ tài liệu thật (4 bộ sách / 80 bài)

1. Xóa hoặc thay thế các thư mục trong `materials/` bằng tài liệu thật theo cấu trúc:
   `materials/<Tên bộ sách>/<01 Tên bài>.pptx` (hoặc `.pdf`).
2. (Tùy chọn) Tạo `materials/links.json` để gắn nút **Tải PPTX** trên màn hình đọc:
   ```json
   { "Tên bộ/01 Tên bài.pptx": "https://drive.google.com/..." }
   ```
3. Chạy `python tools/ingest.py` (dùng `--no-notes`, `--no-hidden` nếu muốn ẩn ghi chú diễn giả / slide ẩn; dùng `--vision-all` nếu muốn chạy Ollama Vision cho mọi slide có hình).
4. Kiểm tra kỹ mục **Danh sách trang cần người duyệt trước khi công bố** trong `data/report.md`.
5. Cập nhật `eval/questions.jsonl` (50–100 câu hỏi thật), chạy `python tools/evaluate.py` để chọn ngưỡng `E5_MIN_COSINE`.

## 3. Triển khai (Render + Vercel)

- **API trên Render**: dùng `Dockerfile` và `render.yaml`. Đặt hai biến môi trường:
  - `CORS_ORIGINS`: URL Vercel của frontend (ví dụ `https://your-app.vercel.app`)
  - `E5_MIN_COSINE`: ngưỡng chọn được từ `tools/evaluate.py`
  - Nếu RAM vượt quá 512 MB trên gói Free, đặt `EMBED_MODE=bm25`.
- **Frontend trên Vercel**: chọn Root Directory là `frontend`, đặt biến môi trường `VITE_API_BASE` trỏ về URL API trên Render.
# Study_Vault_Include_WebLLM
