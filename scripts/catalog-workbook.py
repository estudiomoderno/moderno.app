"""Convert the supplied Moderno workbook without modifying it or contacting a database."""
import argparse
from collections import Counter
from contextlib import closing
import hashlib
import json
import math
from pathlib import Path
import re

from openpyxl import load_workbook


CHAPTER_COLUMNS = ["Código capítulo", "Nombre del capítulo", "Orden", "Nº partidas"]
ITEM_COLUMNS = [
    "Código partida", "Código capítulo", "Capítulo", "Nombre de partida", "Tipo",
    "Unidad", "Mano de obra (€)", "Materiales (€)", "Maquinaria y medios auxiliares (€)",
    "Precio unitario (€)", "Notas originales", "Revisión precio",
]


def read_sheet(workbook, name, columns):
    rows = iter(workbook[name].iter_rows())
    if [cell.value for cell in next(rows)] != columns:
        raise ValueError(f"Cabecera inesperada en {name}")
    for row in rows:
        if any(cell.data_type in ("f", "e") for cell in row):
            raise ValueError(f"Cálculo o error de Excel en {name}, fila {row[0].row}")
        values = [cell.value for cell in row]
        if any(value is not None for value in values):
            yield values


def amount(value):
    return type(value) in (float, int) and math.isfinite(value) and value >= 0


def convert(source):
    expected = hashlib.sha256(source.read_bytes()).hexdigest()
    with closing(load_workbook(source, read_only=True, data_only=False)) as workbook:
        chapters = {}
        for code, name, order, count in read_sheet(workbook, "Capítulos", CHAPTER_COLUMNS):
            if not isinstance(code, str) or not re.fullmatch(r"\d{2}", code) or code in chapters:
                raise ValueError(f"Código de capítulo inválido: {code}")
            if type(order) is not int or type(count) is not int or not isinstance(name, str) or not name:
                raise ValueError(f"Capítulo inválido: {code}")
            chapters[code] = {"code": code, "name": name, "order": order, "count": count}
        items = []
        seen = set()
        for row in read_sheet(workbook, "Catálogo", ITEM_COLUMNS):
            code, chapter_code, family, name, kind, unit, labor, materials, equipment, price, notes, review = row
            chapter = chapters.get(chapter_code)
            if (
                not chapter or not isinstance(code, str) or not code.startswith(chapter_code + ".")
                or code in seen or family != chapter_code + " " + chapter["name"]
                or not all(isinstance(value, str) and value.strip() for value in (name, kind, unit))
                or not amount(price) or any(value is not None and not amount(value) for value in (labor, materials, equipment))
                or (review == "REVISAR: precio cero") != (price == 0)
                or (notes is not None and not isinstance(notes, str))
            ):
                raise ValueError(f"Partida inválida: {code}")
            seen.add(code)
            items.append({
                "code": code, "chapterCode": chapter_code, "chapterOrder": chapter["order"],
                "cat": family, "name": name, "itemType": kind, "tipo": "Partida", "unit": unit,
                "desc": "", "costBreakdown": {"labor": labor, "materials": materials, "equipment": equipment},
                "price": price, "notes": notes, "sourceReview": review, "currency": "EUR",
                "priceStatus": "revisar" if review else "orientativo",
                "catalogImport": expected,
            })
        ordered = sorted(chapters.values(), key=lambda chapter: chapter["order"])
        counts = Counter(item["chapterCode"] for item in items)
        if (
            len(ordered) != 29 or len(items) != 854
            or sum(item["priceStatus"] == "revisar" for item in items) != 37
            or [chapter["order"] for chapter in ordered] != list(range(1, 30))
            or any(counts[chapter["code"]] != chapter["count"] for chapter in ordered)
        ):
            raise ValueError("El inventario no coincide con los 29 capítulos, 854 partidas y 37 precios a revisar")
        return {
            "version": "es-ES-obra-2026.12.01-1", "locale": "es-ES", "sourceSha256": expected,
            "chapters": ordered, "items": sorted(items, key=lambda item: (item["chapterOrder"], item["code"])),
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = convert(args.workbook)
    with args.output.open("x", encoding="utf-8") as output:
        json.dump(data, output, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        output.write("\n")
    print(f"{len(data['chapters'])} capítulos, {len(data['items'])} partidas, 37 precios a revisar")
