FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 MALLOC_ARENA_MAX=2 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
RUN apt-get update && apt-get install -y --no-install-recommends curl libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements-api.txt ./
RUN pip install --no-cache-dir -r requirements-api.txt
RUN mkdir -p models/e5-small-int8 && \
    BASE=https://huggingface.co/intfloat/multilingual-e5-small/resolve/614241f622f53c4eeff9890bdc4f31cfecc418b3 && \
    curl -fL $BASE/onnx/model_qint8_avx512_vnni.onnx -o models/e5-small-int8/model_qint8_avx512_vnni.onnx && \
    curl -fL $BASE/sentencepiece.bpe.model -o models/e5-small-int8/sentencepiece.bpe.model
COPY core ./core
COPY data ./data
COPY api.py ./
CMD ["sh", "-c", "uvicorn api:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
