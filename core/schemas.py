# core/schemas.py
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass
class Slide:
    """Một trang PDF hoặc một slide PowerPoint."""
    slide_no: int
    title: str
    text: str
    lesson: str = "Bài 1"
    needs_ocr: bool = False  # True nếu trang gần như không có text (slide scan/ảnh)
    notes: str = ""          # Ghi chú diễn giả (chỉ có ở PPTX)

    def full_text(self) -> str:
        parts = [self.title.strip(), self.text.strip(), self.notes.strip()]
        return "\n".join(p for p in parts if p)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class SlideChunk:
    """Một cụm slide liên tiếp phục vụ tóm tắt Map–Reduce."""
    chunk_id: int
    lesson: str
    slide_start: int
    slide_end: int
    heading: str
    text: str


@dataclass
class LessonSummary:
    """Bản tóm tắt của 1 bài (1 file)."""
    lesson: str
    file_id: str
    file_name: str
    slide_count: int
    needs_ocr_slides: list[int] = field(default_factory=list)
    overview: str = ""
    key_points: list[str] = field(default_factory=list)
    section_summaries: list[dict[str, Any]] = field(default_factory=list)
    mode: str = "extractive"  # "extractive" | "llm"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Lesson:
    """Một bài học hoàn chỉnh (tương ứng 1 file Drive)."""
    lesson: str
    file_id: str
    file_name: str
    slides: list[Slide] = field(default_factory=list)
    summary: LessonSummary | None = None
    modified_time: str = ""


@dataclass
class Chapter:
    """Một chương gồm nhiều bài học (tương ứng 1 thư mục Drive)."""
    chapter_name: str
    folder_id: str
    lessons: list[Lesson] = field(default_factory=list)
    overview: str = ""
    key_points: list[str] = field(default_factory=list)

    def all_slides(self) -> list[Slide]:
        out: list[Slide] = []
        for lesson in self.lessons:
            out.extend(lesson.slides)
        return out

    def to_dict(self) -> dict[str, Any]:
        return {
            "chapter_name": self.chapter_name,
            "folder_id": self.folder_id,
            "overview": self.overview,
            "key_points": self.key_points,
            "lessons": [
                {
                    "lesson": l.lesson,
                    "file_id": l.file_id,
                    "file_name": l.file_name,
                    "slide_count": len(l.slides),
                    "summary": l.summary.to_dict() if l.summary else None,
                }
                for l in self.lessons
            ],
        }


@dataclass
class Citation:
    """Nguồn trích dẫn gắn vào từng câu trả lời."""
    lesson: str
    slide_no: int
    title: str
    snippet: str
    score: float
    file_id: str = ""

    def label(self) -> str:
        return f"[{self.lesson} · Slide {self.slide_no}]"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Answer:
    """Kết quả hỏi đáp trả về cho người học."""
    question: str
    answer_text: str
    citations: list[Citation] = field(default_factory=list)
    found: bool = True
    mode: str = "extractive"

    def to_dict(self) -> dict[str, Any]:
        return {
            "question": self.question,
            "answer_text": self.answer_text,
            "found": self.found,
            "mode": self.mode,
            "citations": [c.to_dict() for c in self.citations],
        }
