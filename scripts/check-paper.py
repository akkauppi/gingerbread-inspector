"""Independently measure the vectors in a synthetic README permit with PyMuPDF."""
import argparse
from pathlib import Path
from zipfile import ZipFile
import pymupdf

parser = argparse.ArgumentParser()
parser.add_argument("packet", type=Path)
parser.add_argument("--drawing-png", type=Path)
args = parser.parse_args()
mm = 25.4 / 72
with ZipFile(args.packet) as bundle:
    pdf_name = next(n for n in bundle.namelist() if n.startswith(("baking-templates", "leivontakaavat")))
    with pymupdf.open(stream=bundle.read(pdf_name), filetype="pdf") as doc:
        for page in doc:
            assert all(abs(a - b) < 0.02 for a, b in zip(sorted([page.rect.width * mm, page.rect.height * mm]), [210, 297]))
            lines = [item for shape in page.get_drawings() for item in shape["items"] if item[0] == "l"]
            assert any(abs((b - a).x * mm - 50) < 0.01 and abs((b-a).y * mm) < 0.01 for _, a, b in lines)
        print(f"{len(doc)} A4 pages, 50.00 mm reference bar on every page")
    pdf_name = next(n for n in bundle.namelist() if n.endswith("-A3.pdf"))
    with pymupdf.open(stream=bundle.read(pdf_name), filetype="pdf") as doc:
        assert len(doc) == 1
        page = doc[0]
        assert abs(page.rect.width * mm - 420) < 0.02 and abs(page.rect.height * mm - 297) < 0.02
        assert "ARK 001" in page.get_text()
        if args.drawing_png:
            page.get_pixmap(matrix=pymupdf.Matrix(1.3,1.3)).save(args.drawing_png)
        print("One 420 × 297 mm architectural sheet with ARK 001 title block")
