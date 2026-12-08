"""Tests for shared file text extraction, including scanned-PDF OCR."""

from __future__ import annotations

import io

import pytest
from fastapi import HTTPException

from app.services import file_text


def test_text_file_decodes_utf8() -> None:
    out = file_text.extract_text(
        "catatan.md", "text/markdown", "Halo ✔ dunia".encode("utf-8")
    )
    assert "Halo" in out and "dunia" in out


def test_unknown_format_rejected() -> None:
    with pytest.raises(HTTPException):
        file_text.extract_text("data.bin", "application/octet-stream", b"\x00\x01")


def _scan_pdf_bytes(text: str = "Pancasila dan UUD 1945") -> bytes:
    """An image-only PDF (no text layer) that stands in for a scan."""
    pytest.importorskip("PIL")
    pytest.importorskip("pypdfium2")
    pytest.importorskip("rapidocr_onnxruntime")
    from PIL import Image, ImageDraw, ImageFont

    image = Image.new("RGB", (900, 260), "white")
    draw = ImageDraw.Draw(image)
    try:
        font = ImageFont.truetype("arial.ttf", 44)
    except OSError:
        font = ImageFont.load_default()
    draw.text((30, 60), text, fill="black", font=font)
    buffer = io.BytesIO()
    image.save(buffer, "PDF")
    return buffer.getvalue()


def test_scanned_pdf_falls_back_to_ocr() -> None:
    data = _scan_pdf_bytes()
    out = file_text.extract_text("scan.pdf", "application/pdf", data)
    assert "Pancasila" in out
    assert "1945" in out


def test_ocr_can_be_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    data = _scan_pdf_bytes()
    monkeypatch.setattr(
        file_text,
        "get_settings",
        lambda: type(
            "S",
            (),
            {"ocr_enabled": False, "ocr_max_pages": 5, "ocr_render_scale": 2.0},
        )(),
    )
    # Without OCR an image-only PDF yields no text.
    assert file_text.extract_text("scan.pdf", "application/pdf", data).strip() == ""
