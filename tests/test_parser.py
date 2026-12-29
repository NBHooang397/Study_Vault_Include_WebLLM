# tests/test_parser.py
from core.parser import normalize_vi_text


def test_normalize_nfc_vietnamese():
    # Dạng NFD (tổ hợp) phải chuyển về NFC (dựng sẵn) để khớp tìm kiếm
    nfd = "Tie\u0302\u0301ng Vie\u0323\u0302t"
    assert normalize_vi_text(nfd) == "Tiếng Việt"


def test_normalize_whitespace_and_control_chars():
    raw = "  Dòng\t\tmột\x00\x0b\r\n\r\n\r\n   Dòng hai  "
    assert normalize_vi_text(raw) == "Dòng một\n\nDòng hai"
