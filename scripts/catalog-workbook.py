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


def read_sheet(workbook, name, columns, *, start=1, end=None):
    rows = iter(workbook[name].iter_rows(min_row=start, max_row=end))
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


def extension(workbook, chapters, items, digest):
    """Emit only new services. Historical costs and sale prices belong to the study."""
    control = "Control de importación"
    targets = {"30": "30 Interiorismo", "31": "31 Arquitectura"}
    expected = {f"{chapter}.{n:03}" for chapter, count in (("30", 69), ("31", 86))
                for n in range(1, count + 1)}
    by_code = {item["code"]: item for item in items}
    groups = {}
    ranges = read_sheet(workbook, control, ["Capítulo", "Grupo de servicios", "Códigos incluidos"],
                        start=20, end=36)
    for family, group, span in ranges:
        match = re.fullmatch(r"(30|31)\.(\d{3}) a \1\.(\d{3})", str(span))
        if not match or family != targets[match[1]] or not isinstance(group, str) or not group.strip():
            raise ValueError(f"Grupo no válido: {span}")
        for n in range(int(match[2]), int(match[3]) + 1):
            code = f"{match[1]}.{n:03}"
            if code in groups:
                raise ValueError(f"Dos grupos para {code}")
            groups[code] = group
    if groups.keys() != expected or len(set(groups.values())) != 16 or not expected <= by_code.keys():
        raise ValueError("Los 16 grupos deben cubrir las 155 partidas nuevas exactamente una vez")

    references = {}
    links = read_sheet(workbook, control, ["Código existente", "Partida de origen", "Mostrar también en"], start=38)
    for code, name, destinations in links:
        if code not in by_code or code in expected or code in references or by_code[code]["name"] != name:
            raise ValueError(f"Referencia compartida no válida: {code}")
        if destinations not in ("31 Arquitectura", "30 Interiorismo y 31 Arquitectura"):
            raise ValueError(f"Capítulo de destino no válido: {code}")
        references[code] = destinations.split(" y ")
    if len(references) != 24 or sum(len(value) == 2 for value in references.values()) != 6:
        raise ValueError("Se requieren 24 referencias, seis de ellas compartidas por ambos capítulos")
    additions = []
    for code in sorted(expected):
        item = by_code[code]
        if item["cat"] != targets[code[:2]]:
            raise ValueError(f"Capítulo de servicio incorrecto: {code}")
        additions.append({**item, "subcat": groups[code], "desc": item["notes"], "notes": None,
                          "tipo": "Servicio", "cost": None})
    return {"version": "es-ES-servicios-30-31-v1", "sourceSha256": digest, "locale": "es-ES",
            "chapters": chapters, "baseCodes": sorted(by_code.keys() - expected),
            "additions": additions, "references": references}


def convert(source):
    expected = hashlib.sha256(source.read_bytes()).hexdigest()
    with closing(load_workbook(source, read_only=True, data_only=False)) as workbook:
        chapters = {}
        for code, name, order, count in read_sheet(workbook, "Capítulos", CHAPTER_COLUMNS):
            if not isinstance(code, str) or not re.fullmatch(r"\d{2}", code) or code in chapters:
                raise ValueError(f"Código de capítulo inválido: {code}")
            if (not all(amount(n) and int(n) == n for n in (order, count))
                    or not isinstance(name, str) or not name or code != f"{int(order):02}"):
                raise ValueError(f"Capítulo inválido: {code}")
            chapters[code] = {"code": code, "name": name, "order": int(order), "count": int(count)}
        items = []
        seen = set()
        for row in read_sheet(workbook, "Catálogo", ITEM_COLUMNS):
            code, chapter_code, family, name, kind, unit, labor, materials, equipment, price, notes, review = row
            chapter = chapters.get(chapter_code)
            service = chapter_code in ("30", "31")
            if (
                not chapter or not isinstance(code, str) or not code.startswith(chapter_code + ".")
                or code in seen or family != chapter_code + " " + chapter["name"]
                or not all(isinstance(value, str) and value.strip() for value in (name, kind, unit))
                or (service and (kind != "Servicio" or price is not None or review != "REVISAR: precio pendiente"
                                 or not isinstance(notes, str) or not notes.strip()
                                 or any(value is not None for value in (labor, materials, equipment))))
                or (not service and (not amount(price) or (review == "REVISAR: precio cero") != (price == 0)))
                or any(value is not None and not amount(value) for value in (labor, materials, equipment))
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
        expanded = len(ordered) == 31
        if (
            len(ordered) not in (29, 31) or len(items) != (1009 if expanded else 854)
            or sum(item["price"] == 0 for item in items) != 37
            or sum(item["priceStatus"] == "revisar" for item in items) != (192 if expanded else 37)
            or [chapter["order"] for chapter in ordered] != list(range(1, len(ordered) + 1))
            or any(counts[chapter["code"]] != chapter["count"] for chapter in ordered)
        ):
            raise ValueError("El inventario de capítulos, partidas o precios no coincide con el original")
        if expanded:
            return extension(workbook, ordered, items, expected)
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
    if "additions" in data:
        print("31 capítulos, 854 códigos de origen, 155 servicios por valorar y 24 referencias compartidas")
    else:
        print("29 capítulos, 854 partidas, 37 precios a revisar")
