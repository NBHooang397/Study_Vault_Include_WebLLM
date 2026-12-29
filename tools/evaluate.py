# tools/evaluate.py — đo chất lượng và chọn E5_MIN_COSINE
# eval/questions.jsonl, mỗi dòng: {"q": "...", "expect": ["b1-d03:5"]}  (ngoài tài liệu: "expect": [])
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from core.embedder import get_embedder
from core.index import Corpus


def run(corpus: Corpus, items: list[dict]) -> tuple[float, float]:
    hit = refuse = 0
    inside = [x for x in items if x["expect"]]
    outside = [x for x in items if not x["expect"]]
    for x in items:
        got = {f'{p["deck_id"]}:{p["page"]}' for p, _ in corpus.search(x["q"])}
        if x["expect"]:
            hit += bool(got & set(x["expect"]))
        else:
            refuse += not got
    return hit / max(len(inside), 1), refuse / max(len(outside), 1)


if __name__ == "__main__":
    path = sys.argv[1] if len(sys.argv) > 1 else "eval/questions.jsonl"
    items = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
    corpus = Corpus("data", embedder=get_embedder())
    thresholds = [None]
    if corpus.vectors is not None:
        thresholds += [round(0.76 + 0.01 * i, 2) for i in range(17)]
    print("E5_MIN_COSINE | Recall@5 | Từ chối đúng")
    for t in thresholds:
        corpus.min_cosine = t
        r, f = run(corpus, items)
        print(f"{str(t):>13} | {r:8.0%} | {f:.0%}")
