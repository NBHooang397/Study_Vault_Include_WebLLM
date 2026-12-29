# tools/make_sample_materials.py — sinh bộ tài liệu demo tiếng Việt thực tế
# gồm 4 bộ sách, 7 bài (6 PPTX + 1 PDF), ~30 trang có bảng, biểu đồ, hình OCR, group và ghi chú
from __future__ import annotations

import io
import json
from pathlib import Path

import fitz
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

PRIMARY = RGBColor(0x25, 0x63, 0xEB)
ACCENT = RGBColor(0x05, 0x96, 0x69)
DARK = RGBColor(0x0F, 0x17, 0x2A)
MUTED = RGBColor(0x47, 0x55, 0x69)
BG_SOFT = RGBColor(0xF1, 0xF5, 0xFD)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

FONT_CANDIDATES = (
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
    "/System/Library/Fonts/Supplemental/Helvetica.ttf",
    "DejaVuSans.ttf",
)


def _load_font(size: int):
    for path in FONT_CANDIDATES:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def _style_slide(slide, accent_color=PRIMARY, footer_text="Study Vault AI · Tài liệu học tập dùng chung"):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = RGBColor(0xF8, 0xFA, 0xFC)

    # Top accent bar
    bar = slide.shapes.add_shape(1, Inches(0), Inches(0), Inches(13.333), Inches(0.12))
    bar.fill.solid()
    bar.fill.fore_color.rgb = accent_color
    bar.line.fill.background()

    # Footer
    ft = slide.shapes.add_textbox(Inches(0.6), Inches(7.05), Inches(10), Inches(0.35))
    tf = ft.text_frame
    p = tf.paragraphs[0]
    p.text = footer_text
    p.font.size = Pt(11)
    p.font.color.rgb = MUTED


def _new_prs() -> Presentation:
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    return prs


def _add_cover(prs, book: str, title: str, subtitle: str, accent=PRIMARY):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background.fill
    bg.solid()
    bg.fore_color.rgb = DARK

    stripe = slide.shapes.add_shape(1, Inches(0), Inches(0), Inches(0.35), Inches(7.5))
    stripe.fill.solid()
    stripe.fill.fore_color.rgb = accent
    stripe.line.fill.background()

    kicker = slide.shapes.add_textbox(Inches(1.1), Inches(2.0), Inches(10.5), Inches(0.6))
    p = kicker.text_frame.paragraphs[0]
    p.text = book.upper()
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = RGBColor(0x93, 0xC5, 0xFD)

    tbox = slide.shapes.add_textbox(Inches(1.1), Inches(2.6), Inches(11), Inches(2.0))
    tbox.text_frame.word_wrap = True
    p2 = tbox.text_frame.paragraphs[0]
    p2.text = title
    p2.font.size = Pt(46)
    p2.font.bold = True
    p2.font.color.rgb = WHITE

    sbox = slide.shapes.add_textbox(Inches(1.1), Inches(4.8), Inches(10.5), Inches(1.2))
    sbox.text_frame.word_wrap = True
    p3 = sbox.text_frame.paragraphs[0]
    p3.text = subtitle
    p3.font.size = Pt(22)
    p3.font.color.rgb = RGBColor(0xCB, 0xD5, 0xE1)
    return slide


def _add_content_slide(prs, title: str, bullets: list[str], notes: str = "", accent=PRIMARY, hidden: bool = False):
    slide = prs.slides.add_slide(prs.slide_layouts[5])
    _style_slide(slide, accent_color=accent)

    t = slide.shapes.title
    t.left = Inches(0.75)
    t.top = Inches(0.45)
    t.width = Inches(11.8)
    t.height = Inches(0.9)
    t.text = title
    tp = t.text_frame.paragraphs[0]
    tp.font.size = Pt(32)
    tp.font.bold = True
    tp.font.color.rgb = DARK

    # Divider line
    line = slide.shapes.add_shape(1, Inches(0.75), Inches(1.38), Inches(2.2), Inches(0.06))
    line.fill.solid()
    line.fill.fore_color.rgb = accent
    line.line.fill.background()

    if bullets:
        box = slide.shapes.add_textbox(Inches(0.8), Inches(1.75), Inches(11.6), Inches(4.8))
        tf = box.text_frame
        tf.word_wrap = True
        for idx, b in enumerate(bullets):
            p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
            p.text = f"• {b}"
            p.font.size = Pt(21)
            p.font.color.rgb = DARK
            p.space_after = Pt(14)

    if notes:
        slide.notes_slide.notes_text_frame.text = notes
    if hidden:
        slide._element.set("show", "0")
    return slide


def _add_table(slide, rows: list[list[str]], left=0.8, top=2.1, width=11.7, height=3.8, header_rgb=PRIMARY):
    n_rows, n_cols = len(rows), len(rows[0])
    shape = slide.shapes.add_table(n_rows, n_cols, Inches(left), Inches(top), Inches(width), Inches(height))
    tbl = shape.table
    for r, row in enumerate(rows):
        for c, val in enumerate(row):
            cell = tbl.cell(r, c)
            cell.text = val
            cell.fill.solid()
            cell.fill.fore_color.rgb = header_rgb if r == 0 else (BG_SOFT if r % 2 == 0 else WHITE)
            for p in cell.text_frame.paragraphs:
                p.font.size = Pt(17 if r == 0 else 16)
                p.font.bold = r == 0
                p.font.color.rgb = WHITE if r == 0 else DARK


def _make_diagram_image(lines: list[str], heading: str, color=(37, 99, 235)) -> io.BytesIO:
    img = Image.new("RGB", (1400, 420), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.rectangle([12, 12, 1388, 408], outline=color, width=5)
    draw.rectangle([12, 12, 1388, 86], fill=color)
    draw.text((40, 28), heading, fill=(255, 255, 255), font=_load_font(40))
    y = 128
    for ln in lines:
        draw.text((52, y), ln, fill=(15, 23, 42), font=_load_font(38))
        y += 78
    buf = io.BytesIO()
    img.save(buf, "PNG")
    buf.seek(0)
    return buf


def build_calculus(root: Path):
    d = root / "Giải tích 1"
    d.mkdir(parents=True, exist_ok=True)

    # Deck 1: Đạo hàm và Quy tắc chuỗi
    prs = _new_prs()
    _add_cover(prs, "Giải tích 1", "01 Đạo hàm và Quy tắc chuỗi", "Tốc độ biến thiên, công thức cơ bản và đạo hàm hàm hợp")
    _add_content_slide(
        prs,
        "Khái niệm đạo hàm",
        [
            "Đạo hàm f'(x) đo tốc độ biến thiên tức thời của hàm số f tại điểm x.",
            "Về mặt hình học, f'(x0) chính là hệ số góc của tiếp tuyến đồ thị tại x0.",
            "Điều kiện cần: nếu hàm số có đạo hàm tại x0 thì hàm số liên tục tại x0.",
            "Ký hiệu phổ biến: f'(x), df/dx hoặc y' theo quy ước Newton và Leibniz.",
        ],
        notes="Nhấn mạnh sự khác nhau giữa vận tốc trung bình và vận tốc tức thời khi giới hạn delta t tiến về 0.",
    )
    _add_content_slide(
        prs,
        "Quy tắc chuỗi (Đạo hàm hàm hợp)",
        [
            "Với hàm hợp y = f(g(x)), đạo hàm được tính theo công thức: y' = f'(g(x)) · g'(x).",
            "Diễn giải: lấy đạo hàm hàm ngoài tại hàm trong, rồi nhân với đạo hàm của hàm trong.",
            "Ví dụ: hàm y = sin(x^2 + 1) có đạo hàm là y' = 2x · cos(x^2 + 1).",
            "Quy tắc chuỗi là nền tảng của thuật toán lan truyền ngược (backpropagation) trong học sâu.",
        ],
        notes="Cho sinh viên luyện thêm ví dụ e^(3x) và ln(x^2 + 4).",
    )
    s_tbl = _add_content_slide(prs, "Bảng đạo hàm cơ bản", [], accent=PRIMARY)
    _add_table(
        s_tbl,
        [
            ["Hàm số f(x)", "Đạo hàm f'(x)", "Điều kiện xác định"],
            ["x^n", "n · x^(n - 1)", "x > 0 với n không nguyên"],
            ["e^x", "e^x", "Mọi x thuộc R"],
            ["ln(x)", "1 / x", "x > 0"],
            ["sin(x) / cos(x)", "cos(x) / -sin(x)", "Mọi x thuộc R"],
        ],
    )
    _add_content_slide(
        prs,
        "Ghi chú ôn tập (Slide ẩn)",
        [
            "Lỗi thường gặp nhất khi tính đạo hàm hàm hợp là quên nhân với g'(x).",
            "Luôn kiểm tra miền xác định trước khi rút gọn biểu thức đạo hàm.",
        ],
        notes="Slide ẩn dành cho giảng viên nhắc sinh viên trước khi kiểm tra giữa kỳ.",
        hidden=True,
    )
    prs.save(d / "01 Đạo hàm và Quy tắc chuỗi.pptx")

    # Deck 2: Tích phân và Ứng dụng
    prs2 = _new_prs()
    _add_cover(prs2, "Giải tích 1", "02 Tích phân và Ứng dụng", "Nguyên hàm, tích phân từng phần và tính diện tích miền phẳng")
    _add_content_slide(
        prs2,
        "Định lý cơ bản của Giải tích",
        [
            "Nếu F(x) là một nguyên hàm của f(x) liên tục trên [a, b], thì tích phân xác định bằng F(b) - F(a).",
            "Ý nghĩa hình học: biểu diễn diện tích đại số nằm giữa đồ thị f(x) và trục hoành.",
            "Tính chất tuyến tính cho phép tách tổng và đưa hằng số ra ngoài dấu tích phân.",
        ],
    )
    _add_content_slide(
        prs2,
        "Tích phân từng phần",
        [
            "Công thức tích phân từng phần cho tích hai hàm số: ∫ u dv = u·v - ∫ v du.",
            "Thường chọn u theo thứ tự ưu tiên LIATE: Logarit, Lượng giác ngược, Đa thức, Lượng giác, Mũ.",
            "Ví dụ điển hình: tính ∫ x · e^x dx bằng cách đặt u = x và dv = e^x dx.",
        ],
        notes="Kết quả ví dụ ∫ x·e^x dx = (x - 1)·e^x + C.",
    )
    _add_content_slide(
        prs2,
        "Đổi biến số trong tích phân",
        [
            "Phương pháp đổi biến u = g(x) giúp đơn giản hóa biểu thức dưới dấu tích phân.",
            "Khi tính tích phân xác định, bắt buộc đổi cận theo biến mới u(a) và u(b).",
            "Đặc biệt hiệu quả với hàm chứa căn thức bậc hai hoặc hàm lượng giác lồng nhau.",
        ],
    )
    _add_content_slide(
        prs2,
        "Ứng dụng tính diện tích và thể tích",
        [
            "Diện tích giữa hai đường cong y = f(x) và y = g(x) là ∫ |f(x) - g(x)| dx trên [a, b].",
            "Thể tích vật thể tròn xoay quanh trục Ox được tính bằng công thức V = π · ∫ [f(x)]^2 dx.",
        ],
    )
    prs2.save(d / "02 Tích phân và Ứng dụng.pptx")


def build_microbiology(root: Path):
    d = root / "Vi sinh vật học"
    d.mkdir(parents=True, exist_ok=True)

    prs = _new_prs()
    _add_cover(prs, "Vi sinh vật học", "01 Vi khuẩn Gram dương và Gram âm", "Cấu tạo thành tế bào, kỹ thuật nhuộm Gram và thử nghiệm sinh hóa", accent=ACCENT)

    s_pic = _add_content_slide(prs, "Phân biệt cấu tạo thành tế bào", [], accent=ACCENT)
    pic = _make_diagram_image(
        [
            "Gram dương (+): lớp peptidoglycan dày, bắt màu tím tinh thể",
            "Gram âm (-): peptidoglycan mỏng, có màng ngoài chứa LPS",
            "Vi khuẩn hình que Bacillus sinh nội bào tử bền nhiệt",
        ],
        "Sơ đồ nhuộm Gram và hình thái vi khuẩn",
        color=(5, 150, 105),
    )
    s_pic.shapes.add_picture(pic, Inches(0.8), Inches(1.8), width=Inches(11.6))
    grp = s_pic.shapes.add_group_shape()
    tb = grp.shapes.add_textbox(Inches(0.8), Inches(5.6), Inches(11.5), Inches(0.9))
    p = tb.text_frame.paragraphs[0]
    p.text = "Ghi chú thực hành: tẩy màu bằng cồn 95% cần kiểm soát đúng thời gian 10–15 giây để tránh âm tính giả."
    p.font.size = Pt(19)
    p.font.color.rgb = MUTED
    s_pic.notes_slide.notes_text_frame.text = "Thử nghiệm catalase dương tính giúp phân biệt Staphylococcus và Streptococcus."

    s_chart = _add_content_slide(prs, "Tỷ lệ phân bố nhóm vi khuẩn trong mẫu lâm sàng", [], accent=ACCENT)
    chart_data = CategoryChartData()
    chart_data.categories = ["Gram âm đường ruột", "Gram dương cầu khuẩn", "Trực khuẩn Bacillus"]
    chart_data.add_series("Tỷ lệ phần trăm", (52, 34, 14))
    s_chart.shapes.add_chart(
        XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(1.2), Inches(1.9), Inches(10.8), Inches(4.6), chart_data
    )

    _add_content_slide(
        prs,
        "Thử nghiệm sinh hóa Catalase và Oxidase",
        [
            "Enzyme catalase phân giải H2O2 thành nước và khí oxy tạo bọt khí ngay lập tức.",
            "Staphylococcus cho phản ứng catalase dương tính (+), còn Streptococcus cho âm tính (-).",
            "Thử nghiệm oxidase dùng để phát hiện cytochrome c oxidase ở vi khuẩn như Pseudomonas.",
            "Kết hợp nhuộm Gram với phản ứng sinh hóa giúp định danh sơ bộ nhanh trong phòng thí nghiệm.",
        ],
        accent=ACCENT,
    )
    _add_content_slide(
        prs,
        "Cơ chế tác động của kháng sinh nhóm Beta-lactam",
        [
            "Penicillin và cephalosporin ức chế tổng hợp thành tế bào peptidoglycan của vi khuẩn.",
            "Vi khuẩn tiết enzyme beta-lactamase có thể phá hủy vòng beta-lactam gây kháng thuốc.",
            "Phối hợp chất ức chế như axit clavulanic giúp phục hồi hiệu lực kháng sinh.",
        ],
        accent=ACCENT,
    )
    prs.save(d / "01 Vi khuẩn Gram dương và Gram âm.pptx")

    # Deck 2: PDF thuần (kiểm tra luồng đọc PDF trực tiếp)
    pdf_path = d / "02 Chu trình sinh trưởng vi khuẩn.pdf"
    doc = fitz.open()
    pdf_pages = [
        (
            "Chu trình sinh trưởng của vi khuẩn",
            [
                "Trong môi trường nuôi cấy mẻ kín, quần thể vi khuẩn trải qua bốn pha rõ rệt.",
                "Bốn pha gồm: pha tiềm phát (lag), pha lũy thừa (log), pha cân bằng và pha suy vong.",
                "Theo dõi mật độ quang OD600 giúp xác định nhanh thời điểm vi khuẩn bước vào pha log.",
            ],
        ),
        (
            "Pha tiềm phát và pha lũy thừa",
            [
                "Pha tiềm phát (lag phase): tế bào tổng hợp enzyme thích nghi với môi trường mới, số lượng chưa tăng.",
                "Pha lũy thừa (log phase): vi khuẩn phân chia với tốc độ tối đa và thời gian thế hệ ngắn nhất.",
                "Đây là giai đoạn tế bào nhạy cảm nhất với kháng sinh ức chế tổng hợp thành tế bào.",
            ],
        ),
        (
            "Pha cân bằng và pha suy vong",
            [
                "Pha cân bằng xảy ra khi chất dinh dưỡng cạn kiệt và chất thải tích tụ, tốc độ sinh bằng tốc độ chết.",
                "Ở pha cân bằng, một số loài Bacillus bắt đầu hình thành nội bào tử để chống chịu điều kiện bất lợi.",
                "Pha suy vong: số tế bào chết vượt trội theo hàm mũ cho tới khi quần thể giảm sâu.",
            ],
        ),
        (
            "Yếu tố môi trường ảnh hưởng sinh trưởng",
            [
                "Nhiệt độ tối ưu phân chia vi khuẩn thành ưa lạnh, ưa ấm (37 độ C) và ưa nhiệt.",
                "Độ pH trung tính 6.5 đến 7.5 phù hợp với đa số vi khuẩn gây bệnh trên người.",
                "Nhu cầu oxy chia thành hiếu khí bắt buộc, kỵ khí bắt buộc và kỵ khí tùy tiện.",
            ],
        ),
    ]
    for title, bullets in pdf_pages:
        page = doc.new_page(width=960, height=540)
        page.draw_rect(fitz.Rect(0, 0, 960, 10), color=None, fill=(5 / 255, 150 / 255, 105 / 255))
        page.insert_textbox(
            fitz.Rect(56, 40, 900, 100),
            title,
            fontsize=28,
            fontname="arial-vi",
            fontfile="/System/Library/Fonts/Supplemental/Arial.ttf",
            color=(15 / 255, 23 / 255, 42 / 255),
        )
        y = 148
        for b in bullets:
            # Dùng font hệ thống hỗ trợ Unicode tiếng Việt để PyMuPDF lưu text chính xác
            page.insert_textbox(
                fitz.Rect(56, y, 900, y + 90),
                f"• {b}",
                fontsize=18,
                fontname="arial-vi",
                fontfile="/System/Library/Fonts/Supplemental/Arial.ttf",
                color=(30 / 255, 41 / 255, 59 / 255),
            )
            y += 96
        page.insert_text((56, 510), "Study Vault AI · Vi sinh vật học", fontsize=11, fontname="helv", color=(100 / 255, 116 / 255, 139 / 255))
    doc.save(str(pdf_path))
    doc.close()


def build_sql(root: Path):
    d = root / "Cơ sở dữ liệu và SQL"
    d.mkdir(parents=True, exist_ok=True)
    indigo = RGBColor(0x4F, 0x46, 0xE5)

    prs = _new_prs()
    _add_cover(prs, "Cơ sở dữ liệu và SQL", "01 Truy vấn SQL JOIN và Window Function", "Kết hợp bảng, tổng hợp nhóm và tính toán trên cửa sổ dữ liệu", accent=indigo)
    _add_content_slide(
        prs,
        "Các loại phép nối JOIN trong SQL",
        [
            "INNER JOIN chỉ trả về các dòng có khóa khớp ở cả hai bảng.",
            "LEFT JOIN giữ nguyên mọi dòng của bảng bên trái; cột không khớp bên phải nhận giá trị NULL.",
            "RIGHT JOIN và FULL OUTER JOIN hữu ích khi kiểm toán bản ghi thiếu giữa hai hệ thống.",
            "Luôn đặt điều kiện nối rõ ràng trong mệnh đề ON để tránh tích Đề-các ngoài ý muốn.",
        ],
        accent=indigo,
    )
    _add_content_slide(
        prs,
        "GROUP BY và lọc nhóm bằng HAVING",
        [
            "WHERE lọc từng dòng thô trước khi gom nhóm; HAVING lọc kết quả sau khi đã tính hàm tổng hợp.",
            "Các hàm tổng hợp phổ biến: COUNT(*), SUM(), AVG(), MIN() và MAX().",
            "Mọi cột nằm ở SELECT không bọc trong hàm tổng hợp bắt buộc xuất hiện trong GROUP BY.",
        ],
        accent=indigo,
    )
    _add_content_slide(
        prs,
        "Hàm cửa sổ Window Function",
        [
            "Window function tính toán trên nhóm dòng liên quan (OVER PARTITION BY) mà không gộp mất dòng chi tiết.",
            "ROW_NUMBER() đánh số thứ tự duy nhất; RANK() bỏ qua hạng khi hòa; DENSE_RANK() đánh hạng liên tiếp.",
            "LAG() và LEAD() giúp so sánh giá trị kỳ hiện tại với kỳ trước hoặc kỳ sau trong chuỗi thời gian.",
        ],
        accent=indigo,
        notes="Window function rất hay xuất hiện trong phỏng vấn Data Engineer.",
    )
    s_tbl = _add_content_slide(prs, "So sánh GROUP BY và Window Function", [], accent=indigo)
    _add_table(
        s_tbl,
        [
            ["Tiêu chí", "GROUP BY", "Window Function (OVER)"],
            ["Số dòng đầu ra", "Gộp thành 1 dòng mỗi nhóm", "Giữ nguyên số dòng gốc"],
            ["Từ khóa chính", "GROUP BY, HAVING", "PARTITION BY, ORDER BY"],
            ["Ứng dụng tiêu biểu", "Doanh thu tổng theo tháng", "Top 3 sản phẩm mỗi danh mục, lũy kế"],
        ],
        header_rgb=indigo,
    )
    prs.save(d / "01 Truy vấn SQL JOIN và Window Function.pptx")

    # Deck 2: Thiết kế Star Schema
    prs2 = _new_prs()
    _add_cover(prs2, "Cơ sở dữ liệu và SQL", "02 Mô hình dữ liệu Kho dữ liệu (Star Schema)", "Grain, bảng Fact, bảng Dimension và chuẩn hóa SCD Type 2", accent=indigo)
    _add_content_slide(
        prs2,
        "Xác định Grain trước khi thiết kế bảng Fact",
        [
            "Grain định nghĩa ý nghĩa của đúng một dòng trong bảng Fact (ví dụ: một mặt hàng trong một đơn).",
            "Bảng Fact lưu các chỉ số đo lường định lượng (doanh thu, số lượng) và khóa ngoại nối sang Dimension.",
            "Không trộn nhiều cấp độ grain trong cùng một bảng Fact để tránh tính trùng khi cộng tổng.",
        ],
        accent=indigo,
    )
    _add_content_slide(
        prs2,
        "Bảng Dimension và Star Schema",
        [
            "Bảng Dimension chứa ngữ cảnh mô tả như thời gian, khách hàng, sản phẩm và cửa hàng.",
            "Star Schema nối trực tiếp Fact tới các Dimension giúp câu truy vấn BI ít phép JOIN và dễ đọc.",
            "Sử dụng surrogate key (khóa thay thế) để tách biệt kho dữ liệu khỏi thay đổi ID hệ thống nguồn.",
        ],
        accent=indigo,
    )
    _add_content_slide(
        prs2,
        "Quản lý lịch sử với SCD Type 2",
        [
            "Slowly Changing Dimension Type 2 giữ lại toàn bộ lịch sử thay đổi bằng cách thêm dòng mới.",
            "Ba cột quản lý chuẩn: valid_from, valid_to và is_current đánh dấu phiên bản hiện hành.",
            "Khác với Type 1 (ghi đè mất lịch sử), Type 2 bảo toàn báo cáo doanh thu chính xác theo từng thời điểm.",
        ],
        accent=indigo,
    )
    _add_content_slide(
        prs2,
        "Tổng kết mô hình Star Schema",
        [
            "Luôn kiểm tra grain trước khi thêm chỉ số mới vào bảng Fact.",
            "Tách rõ khóa thay thế (surrogate key) và khóa nghiệp vụ (business key).",
            "Chọn SCD Type 1 hay Type 2 dựa trên yêu cầu lưu vết báo cáo lịch sử.",
        ],
        accent=indigo,
    )
    prs2.save(d / "02 Thiết kế Star Schema và SCD.pptx")


def build_ml(root: Path):
    d = root / "Nhập môn Học máy"
    d.mkdir(parents=True, exist_ok=True)
    slate_blue = RGBColor(0x0E, 0x74, 0x90)

    prs = _new_prs()
    _add_cover(prs, "Nhập môn Học máy", "01 Đánh giá mô hình và Chống rò rỉ dữ liệu", "Precision, Recall, F1-score, Cross-validation và Data Leakage", accent=slate_blue)
    _add_content_slide(
        prs,
        "Precision, Recall và F1-score",
        [
            "Precision đo độ chính xác trong số các mẫu được mô hình dự đoán là dương tính: TP / (TP + FP).",
            "Recall đo khả năng phát hiện đúng trên tổng số mẫu dương tính thật: TP / (TP + FN).",
            "F1-score là trung bình điều hòa giữa Precision và Recall, phù hợp khi dữ liệu mất cân bằng lớp.",
            "Với bài toán y khoa sàng lọc bệnh, thường ưu tiên Recall cao để hạn chế bỏ sót ca bệnh thật.",
        ],
        accent=slate_blue,
    )
    _add_content_slide(
        prs,
        "Rò rỉ dữ liệu (Data Leakage)",
        [
            "Data leakage xảy ra khi thông tin từ tập kiểm thử hoặc tương lai lọt vào quá trình huấn luyện.",
            "Lỗi phổ biến: chuẩn hóa StandardScaler hoặc điền thiếu trên toàn bộ dataset trước khi chia train/test.",
            "Cách phòng tránh: bọc mọi bước tiền xử lý và mô hình vào sklearn Pipeline rồi fit trên train.",
        ],
        accent=slate_blue,
        notes="Nhắc thêm về GroupKFold khi một bệnh nhân hoặc người dùng xuất hiện nhiều dòng.",
    )
    _add_content_slide(
        prs,
        "Quá khớp (Overfitting) và K-Fold Cross-Validation",
        [
            "Overfitting biểu hiện qua độ chính xác rất cao trên tập train nhưng giảm mạnh trên tập validation.",
            "K-Fold Cross-Validation chia dữ liệu thành K phần để đánh giá mô hình ổn định và giảm phương sai.",
            "Sử dụng StratifiedKFold cho bài toán phân loại nhằm giữ nguyên tỷ lệ nhãn giữa các fold.",
        ],
        accent=slate_blue,
    )
    _add_content_slide(
        prs,
        "Tìm kiếm lai BM25 và Vector ngữ nghĩa (Hybrid Search)",
        [
            "BM25 mạnh khi người dùng gõ đúng thuật ngữ kỹ thuật, mã số hoặc cụm từ chính xác.",
            "Embedding E5 nắm bắt tốt ngữ nghĩa khi người dùng diễn đạt khác hoặc dùng câu hỏi tiếng Anh.",
            "Thuật toán Reciprocal Rank Fusion (RRF) kết hợp thứ hạng hai nguồn với hằng số K = 60.",
        ],
        accent=slate_blue,
    )
    prs.save(d / "01 Đánh giá mô hình và Tìm kiếm lai.pptx")


def main():
    root = Path("materials")
    build_calculus(root)
    build_microbiology(root)
    build_sql(root)
    build_ml(root)
    links = {
        "Giải tích 1/01 Đạo hàm và Quy tắc chuỗi.pptx": "https://drive.google.com/",
    }
    (root / "links.json").write_text(json.dumps(links, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Đã tạo bộ tài liệu demo tại materials/ (4 bộ, 7 bài).")


if __name__ == "__main__":
    main()
