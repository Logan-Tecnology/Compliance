from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse
from fastapi.concurrency import run_in_threadpool
from docling.document_converter import DocumentConverter, PdfFormatOption
from docling.datamodel.base_models import InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions
import os
import tempfile
import threading

import pypdfium2 as pdfium

app = FastAPI(title="Docling PDF -> Markdown")

MAX_PAGES = int(os.getenv("DOCLING_MAX_PAGES", "80"))
FAST_PDF_TEXT = os.getenv("DOCLING_FAST_PDF_TEXT", "true").lower() != "false"
OCR_ENABLED = os.getenv("DOCLING_OCR_ENABLED", "true").lower() != "false"
TABLE_STRUCTURE = os.getenv("DOCLING_TABLE_STRUCTURE", "false").lower() == "true"
MIN_TEXT_CHARS = int(os.getenv("DOCLING_MIN_TEXT_CHARS", "500"))
MIN_TEXT_PAGE_RATIO = float(os.getenv("DOCLING_MIN_TEXT_PAGE_RATIO", "0.5"))

_convert_lock = threading.Lock()


def _pdf_pipeline_options(do_ocr: bool) -> PdfPipelineOptions:
    options = PdfPipelineOptions()
    options.do_ocr = do_ocr
    options.do_table_structure = TABLE_STRUCTURE
    options.generate_page_images = False
    options.generate_picture_images = False
    options.generate_table_images = False
    options.images_scale = 1.0
    options.ocr_batch_size = 1
    options.layout_batch_size = 1
    options.table_batch_size = 1
    return options


# Converte PDFs com camada de texto sem OCR (rápido) e mantém um conversor
# separado para PDFs digitalizados, com OCR.
_text_converter = DocumentConverter(
    format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=_pdf_pipeline_options(False))}
)
_ocr_converter = DocumentConverter(
    format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=_pdf_pipeline_options(True))}
)
_general_converter = DocumentConverter()


def _extract_pdf_text(path: str):
    document = pdfium.PdfDocument(path)
    total_pages = len(document)
    limit = min(total_pages, MAX_PAGES)

    pages = []
    text_pages = 0
    text_chars = 0

    for index in range(limit):
        text = document[index].get_textpage().get_text_range() or ""
        text = text.replace("\r\n", "\n").replace("\r", "\n").strip()
        if len(text) >= 20:
            text_pages += 1
        text_chars += len(text)
        pages.append(f"## Página {index + 1}\n{text}" if text else f"## Página {index + 1}")

    markdown = "\n\n".join(pages)
    if total_pages > limit:
        markdown += f"\n\n[Documento processado até a página {limit} de {total_pages}.]"

    ratio = (text_pages / limit) if limit else 0
    return markdown, {
        "mode": "pdf-text",
        "pages": total_pages,
        "processed_pages": limit,
        "chars": text_chars,
        "text_pages": text_pages,
        "text_page_ratio": round(ratio, 3),
    }


def _convert_sync(path: str, filename: str):
    ext = os.path.splitext(filename or "")[1].lower()

    if ext == ".pdf" or ext == "":
        if FAST_PDF_TEXT:
            markdown, stats = _extract_pdf_text(path)
            if stats["chars"] >= MIN_TEXT_CHARS and stats["text_page_ratio"] >= MIN_TEXT_PAGE_RATIO:
                return markdown, stats

        converter = _ocr_converter if OCR_ENABLED else _text_converter
        page_range = None
        try:
            total_pages = len(pdfium.PdfDocument(path))
            if total_pages > MAX_PAGES:
                page_range = (1, MAX_PAGES)
        except Exception:
            total_pages = None

        result = converter.convert(path, page_range=page_range) if page_range else converter.convert(path)
        markdown = result.document.export_to_markdown()
        if total_pages and total_pages > MAX_PAGES:
            markdown += f"\n\n[Documento processado até a página {MAX_PAGES} de {total_pages}.]"
        return markdown, {
            "mode": "docling-ocr" if OCR_ENABLED else "docling-text",
            "pages": total_pages,
            "chars": len(markdown),
        }

    result = _general_converter.convert(path)
    markdown = result.document.export_to_markdown()
    return markdown, {"mode": "docling-general", "chars": len(markdown)}


def _run_conversion(path: str, filename: str):
    # Uma conversão por vez evita picos de memória e OOM no host.
    with _convert_lock:
        return _convert_sync(path, filename)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/convert")
async def convert(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Arquivo não informado.")

    suffix = os.path.splitext(file.filename)[1] or ".pdf"
    content = await file.read()

    if not content:
        raise HTTPException(status_code=400, detail="Arquivo vazio.")

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        # Executa em thread separada para manter /health responsivo durante a conversão.
        markdown, stats = await run_in_threadpool(_run_conversion, tmp_path, file.filename)

        return JSONResponse(
            {
                "filename": file.filename,
                "markdown": markdown,
                "mode": stats.get("mode"),
                "pages": stats.get("pages"),
                "chars": stats.get("chars"),
            }
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Falha na conversão: {exc}") from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)
