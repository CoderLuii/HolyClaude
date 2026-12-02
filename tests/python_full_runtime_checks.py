import asyncio
from io import BytesIO
from importlib.resources import files
import socket

import pytest
import pytest_asyncio


def test_document_roundtrips(tmp_path):
    import cairosvg
    import img2pdf
    import matplotlib
    import openpyxl
    import pymupdf
    import xlsxwriter
    from docx import Document
    from PIL import Image
    from pptx import Presentation
    from pptx.util import Inches
    from reportlab.pdfgen.canvas import Canvas
    from weasyprint import HTML

    sample = "HolyClaude document fixture"
    pdf = tmp_path / "text.pdf"
    canvas = Canvas(str(pdf), pagesize=(612, 792))
    canvas.setTitle(sample)
    canvas.setFont("Helvetica", 12)
    canvas.drawString(72, 700, sample)
    canvas.save()
    with pymupdf.open(pdf) as doc:
        assert sample in doc[0].get_text()
        assert doc.metadata["title"] == sample
        assert (doc[0].rect.width, doc[0].rect.height) == (612, 792)
        spans = doc[0].get_text("dict")["blocks"][0]["lines"][0]["spans"]
        assert any(span["font"] == "Helvetica" and span["text"] == sample for span in spans)
        assert doc[0].get_pixmap().width == 612
    with pymupdf.open(stream=HTML(string=f"<p>{sample}</p>").write_pdf(), filetype="pdf") as doc:
        assert sample in doc[0].get_text()

    svg = b'<svg xmlns="http://www.w3.org/2000/svg" width="12" height="8"><rect width="12" height="8" fill="red"/></svg>'
    png = cairosvg.svg2png(bytestring=svg)
    with Image.open(BytesIO(png)) as picture:
        assert picture.size == (12, 8)
        assert picture.getpixel((5, 3))[:3] == (255, 0, 0)
    with pymupdf.open(stream=img2pdf.convert(png), filetype="pdf") as doc:
        assert len(doc) == 1

    matplotlib.use("Agg")
    from matplotlib import pyplot as plt
    import seaborn as sns
    figure, axes = plt.subplots()
    sns.lineplot(x=[1, 2], y=[3, 5], ax=axes)
    figure.savefig(tmp_path / "plot.png")
    plt.close(figure)
    with Image.open(tmp_path / "plot.png") as picture:
        assert picture.width > 100

    xlsx = tmp_path / "values.xlsx"
    with xlsxwriter.Workbook(str(xlsx)) as book:
        book.add_worksheet().write(0, 0, sample)
    book = openpyxl.load_workbook(xlsx, read_only=True)
    assert book.active["A1"].value == sample
    book.close()
    word = Document()
    word.add_paragraph(sample)
    word.save(tmp_path / "text.docx")
    assert Document(tmp_path / "text.docx").paragraphs[0].text == sample
    presentation = Presentation()
    slide = presentation.slides.add_slide(presentation.slide_layouts[6])
    slide.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(1)).text = sample
    presentation.save(tmp_path / "text.pptx")
    assert Presentation(tmp_path / "text.pptx").slides[0].shapes[0].text == sample


@pytest_asyncio.fixture
async def local_api():
    import uvicorn
    from fastapi import FastAPI
    app = FastAPI()

    @app.get("/status")
    async def status():
        return {"ready": True}

    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        server = uvicorn.Server(uvicorn.Config(app, lifespan="off", log_level="error"))
        task = asyncio.create_task(server.serve(sockets=[listener]))
        try:
            async with asyncio.timeout(10):
                while not server.started:
                    if task.done():
                        await task
                    await asyncio.sleep(0.01)
            yield f"http://127.0.0.1:{listener.getsockname()[1]}"
        finally:
            server.should_exit = True
            await asyncio.wait_for(task, timeout=10)


@pytest.mark.asyncio
async def test_fastapi_http_clients(local_api):
    import aiohttp
    import httpx
    async with httpx.AsyncClient(trust_env=False) as client:
        response = await client.get(local_api + "/status")
        assert response.json() == {"ready": True}
    async with aiohttp.ClientSession() as client:
        async with client.get(local_api + "/status") as response:
            assert await response.json() == {"ready": True}


def test_onnx_layout_offline(tmp_path, monkeypatch):
    import hashlib
    import numpy as np
    import onnxruntime as ort
    import pymupdf
    import pymupdf4llm
    assert set(ort.get_available_providers()) == {"CPUExecutionProvider", "AzureExecutionProvider"}
    assert "git-commit-id=fab30a4" in ort.get_build_info()
    model = files("onnxruntime.datasets").joinpath("mul_1.onnx").read_bytes()
    assert hashlib.sha256(model).hexdigest() == "71f431c4e9321ec6fbeb158d02ed240459a7dcc98673fa79a4f439ce42efaf10"
    options = ort.SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    session = ort.InferenceSession(model, sess_options=options, providers=["CPUExecutionProvider"])
    data = np.ones((3, 2), dtype=np.float32)
    np.testing.assert_array_equal(session.run(["Y"], {"X": data})[0], np.arange(1, 7).reshape(3, 2))
    pdf = tmp_path / "layout.pdf"
    with pymupdf.open() as doc:
        page = doc.new_page()
        page.insert_text((72, 72), "Quarterly Report", fontsize=22)
        page.insert_text((72, 145), "Net revenue was twelve units.")
        doc.save(pdf)
    layout_providers = []
    run_model = ort.InferenceSession.run

    def observe_model(current, *args, **kwargs):
        layout_providers.append(current.get_providers())
        return run_model(current, *args, **kwargs)

    monkeypatch.setattr(ort.InferenceSession, "run", observe_model)
    markdown = pymupdf4llm.to_markdown(str(pdf))
    assert "Quarterly Report" in markdown and "twelve units" in markdown
    assert any("CPUExecutionProvider" in providers for providers in layout_providers)
