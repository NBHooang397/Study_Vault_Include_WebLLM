# core/embedder.py
from __future__ import annotations

import gc
import os
from functools import lru_cache
from pathlib import Path

import numpy as np

MODEL_DIR = Path(os.environ.get("E5_MODEL_DIR", Path(__file__).resolve().parent.parent / "models" / "e5-small-int8"))
ONNX_NAME = os.environ.get("E5_ONNX_FILE", "model_qint8_avx512_vnni.onnx")
EMBED_DIM = 384
MAX_LENGTH = 256


class _SentencePieceBackend:
    """Tokenizer gọn nhẹ (~66 MB RSS thay vì ~380 MB của tokenizers JSON 250k Unigram)."""

    def __init__(self, model_path: Path, max_length: int = MAX_LENGTH):
        import sentencepiece as spm

        self.sp = spm.SentencePieceProcessor(model_file=str(model_path))
        self.max_length = max_length

    def encode_batch(self, texts: list[str]) -> tuple[np.ndarray, np.ndarray]:
        seqs: list[list[int]] = []
        max_len = 0
        limit = self.max_length - 2
        for text in texts:
            raw = self.sp.encode(text, out_type=int)
            # Fairseq XLM-RoBERTa ID mapping: <unk>:0->3, <s>:1->0, </s>:2->2, >=3 -> id + 1
            mapped = [3 if i == 0 else (0 if i == 1 else (2 if i == 2 else i + 1)) for i in raw[:limit]]
            ids = [0] + mapped + [2]
            seqs.append(ids)
            if len(ids) > max_len:
                max_len = len(ids)

        input_ids = np.ones((len(seqs), max_len), dtype=np.int64)  # <pad> = 1
        attn_mask = np.zeros((len(seqs), max_len), dtype=np.int64)
        for row, ids in enumerate(seqs):
            n = len(ids)
            input_ids[row, :n] = ids
            attn_mask[row, :n] = 1
        return input_ids, attn_mask


def _mean_pool(last_hidden: np.ndarray, attention_mask: np.ndarray) -> np.ndarray:
    mask_exp = np.expand_dims(attention_mask, axis=-1).astype(np.float32)
    summed = (last_hidden * mask_exp).sum(axis=1)
    counts = np.clip(mask_exp.sum(axis=1), a_min=1e-9, a_max=None)
    return summed / counts


def _l2_normalize(vecs: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs / np.clip(norms, a_min=1e-9, a_max=None)


class E5OnnxEmbedder:
    """Bộ tạo vector 384 chiều bằng multilingual-e5-small ONNX INT8 (tiết kiệm RAM)."""

    def __init__(self, model_dir: Path = MODEL_DIR, onnx_file: str = ONNX_NAME):
        import onnxruntime as ort

        onnx_path = model_dir / onnx_file
        spm_path = model_dir / "sentencepiece.bpe.model"
        tok_path = model_dir / "tokenizer.json"

        if not onnx_path.exists() or (not spm_path.exists() and not tok_path.exists()):
            raise FileNotFoundError(
                f"Chưa có model E5 ONNX tại {model_dir}. "
                "Hãy tải model_qint8_avx512_vnni.onnx và sentencepiece.bpe.model (hoặc tokenizer.json) từ "
                "https://huggingface.co/intfloat/multilingual-e5-small/tree/main "
                "(hoặc đặt EMBED_MODE=bm25 để chỉ chạy từ khóa)."
            )

        self._sp_backend: _SentencePieceBackend | None = None
        self.tokenizer = None
        if spm_path.exists():
            try:
                self._sp_backend = _SentencePieceBackend(spm_path, max_length=MAX_LENGTH)
            except ImportError:
                self._sp_backend = None

        if self._sp_backend is None:
            from tokenizers import Tokenizer

            if not tok_path.exists():
                raise FileNotFoundError(
                    f"Cần cài sentencepiece để đọc {spm_path.name} hoặc cung cấp {tok_path.name}."
                )
            self.tokenizer = Tokenizer.from_file(str(tok_path))
            self.tokenizer.enable_truncation(max_length=MAX_LENGTH)
            self.tokenizer.enable_padding(pad_id=1, pad_token="<pad>")

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        opts.enable_cpu_mem_arena = False
        opts.enable_mem_pattern = False
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
        opts.add_session_config_entry("session.disable_prepacking", "1")

        self.session = ort.InferenceSession(
            str(onnx_path),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )
        self.input_names = {inp.name for inp in self.session.get_inputs()}
        gc.collect()

    def _encode_batch(self, texts: list[str]) -> np.ndarray:
        if self._sp_backend is not None:
            input_ids, attn_mask = self._sp_backend.encode_batch(texts)
        else:
            encs = self.tokenizer.encode_batch(texts)
            input_ids = np.array([e.ids for e in encs], dtype=np.int64)
            attn_mask = np.array([e.attention_mask for e in encs], dtype=np.int64)

        feed: dict[str, np.ndarray] = {
            "input_ids": input_ids,
            "attention_mask": attn_mask,
        }
        if "token_type_ids" in self.input_names:
            feed["token_type_ids"] = np.zeros_like(input_ids)

        last_hidden = self.session.run(None, feed)[0]
        pooled = _mean_pool(last_hidden, attn_mask)
        return _l2_normalize(pooled).astype(np.float32)

    def embed_passages(self, texts: list[str], batch_size: int = 8) -> np.ndarray:
        """Tạo vector cho các slide (thêm tiền tố 'passage: ')."""
        if not texts:
            return np.zeros((0, EMBED_DIM), dtype=np.float32)
        prefixed = [f"passage: {t[:900]}" for t in texts]
        batches = [
            self._encode_batch(prefixed[i : i + batch_size])
            for i in range(0, len(prefixed), batch_size)
        ]
        return np.vstack(batches)

    def embed_query(self, query: str) -> np.ndarray:
        """Tạo vector cho câu hỏi (thêm tiền tố 'query: ')."""
        return self._encode_batch([f"query: {query.strip()}"])[0]


@lru_cache(maxsize=1)
def get_embedder() -> E5OnnxEmbedder | None:
    """Lazy singleton: chỉ nạp 1 lần khi dùng và tự trả None nếu EMBED_MODE=bm25."""
    if os.environ.get("EMBED_MODE", "e5").strip().lower() == "bm25":
        return None
    try:
        return E5OnnxEmbedder()
    except FileNotFoundError:
        return None
