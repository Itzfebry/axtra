"""Extract plain text from uploaded TXT/MD/PDF files.

Shared by chat document attachments, study-material imports, and CV uploads so
the format rules stay in one place. PDFs that carry no real text layer (scans /
images) fall back to offline OCR via RapidOCR + pypdfium2 — both pip-only, so no
system binary (e.g. Tesseract) is required.
"""

from __future__ import annotations

import io
import threading

from fastapi import HTTPException, status

from app.config import get_settings

TEXT_EXTENSIONS = (".txt", ".md", ".markdown", ".csv", ".json", ".log")
PDF_EXTENSIONS = (".pdf",)

# A PDF whose extracted text is shorter than this is treated as image-only.
_MIN_TEXT_CHARS = 16

_ocr_lock = threading.Lock()
_ocr_engine = None


def safe_filename(name: str | None) -> str:
    base = (name or "dokumen").replace("\\", "/").split("/")[-1].strip()
    return base[:200] or "dokumen"


def _ocr_pdf(data: bytes, *, max_pages: int, scale: float) -> str:
    """OCR a scanned PDF by rendering pages to images and running RapidOCR.

    Returns "" (never raises) when the OCR extras are unavailable so the caller
    can fall back to whatever the text layer produced.
    """
    try:
        import pypdfium2 as pdfium
        from rapidocr_onnxruntime import RapidOCR
    except ImportError:  # pragma: no cover - optional dependency guard
        return ""

    global _ocr_engine
    if _ocr_engine is None:
        with _ocr_lock:
            if _ocr_engine is None:
                _ocr_engine = RapidOCR()
    engine = _ocr_engine

    try:
        document = pdfium.PdfDocument(data)
    except Exception:  # noqa: BLE001 - let the text-layer result stand
        return ""

    lines: list[str] = []
    try:
        for index in range(min(len(document), max_pages)):
            image = document[index].render(scale=scale).to_pil()
            result, _ = engine(image)
            for item in result or []:
                text = str(item[1]).strip()
                if text:
                    lines.append(text)
    except Exception:  # noqa: BLE001 - partial OCR beats no OCR
        pass
    finally:
        document.close()
    return "\n".join(lines).strip()


def extract_text(filename: str, mime_type: str, data: bytes) -> str:
    lower = filename.lower()
    if lower.endswith(PDF_EXTENSIONS) or mime_type == "application/pdf":
        try:
            from pypdf import PdfReader
        except ImportError as exc:  # pragma: no cover - dependency guard
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Dukungan PDF belum terpasang di server.",
            ) from exc
        try:
            reader = PdfReader(io.BytesIO(data))
            text = "\n".join(
                (page.extract_text() or "") for page in reader.pages
            ).strip()
        except Exception as exc:  # noqa: BLE001 - surface a friendly error
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail=f"Gagal membaca PDF: {exc}",
            ) from exc
        if len(text) >= _MIN_TEXT_CHARS:
            return text
        settings = get_settings()
        if not settings.ocr_enabled:
            return text
        # No usable text layer: this is likely a scan — OCR it instead.
        return (
            _ocr_pdf(
                data,
                max_pages=settings.ocr_max_pages,
                scale=settings.ocr_render_scale,
            )
            or text
        )

    if lower.endswith(TEXT_EXTENSIONS) or mime_type.startswith("text/"):
        for encoding in ("utf-8-sig", "utf-8", "utf-16", "latin-1"):
            try:
                return data.decode(encoding).strip()
            except UnicodeDecodeError:
                continue
        return data.decode("utf-8", errors="replace").strip()

    raise HTTPException(
        status.HTTP_400_BAD_REQUEST,
        detail="Format tidak didukung. Gunakan TXT, MD, atau PDF.",
    )
