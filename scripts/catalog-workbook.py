"""Convert the supplied Moderno workbook without modifying it or contacting a database."""
import argparse
from collections import Counter
from contextlib import closing
from decimal import Decimal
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
V3_COLUMNS = [
    "Código partida", "Código capítulo", "Capítulo", "Nombre de partida", "Descripción breve",
    "Tipo", "Unidad", "Mano de obra (€)", "Materiales (€)", "Maquinaria y medios auxiliares (€)",
    "Precio de coste (€)", "Precio de venta sin IVA (€)", "Notas y observaciones", "Estado de precio",
    "Unidad original",
]
UNIT_COLUMNS = ["Unidad seleccionable", "Descripción", "Equivalencias en el origen"]
UNIT_KEYS = ["m²", "ud", "ml", "m³", "h", "jor", "kg", "mes", "kW", "%", "pa", "t"]
STORAGE_UNIT = {"m²": "m2", "m³": "m3"}
OBSOLETE_NOTE = "Referencia estimada 2026 (Andalucía)"


def lower_initial(text):
    return text if not re.match(r"[A-ZÁÉÍÓÚÑ][a-záéíóúñ]", text) else text[0].lower() + text[1:]


def brief_description(name, supplied, kind, unit, unit_names, chapter):
    """Rewrite the workbook's boilerplate using the line's own scope and classification."""
    boilerplate = f"{name}. Unidad de medición: {unit_names[unit].lower()}."
    if supplied != boilerplate and not supplied.startswith(name + ". Unidad de medición: "):
        return supplied.strip()
    scope = lower_initial(name.strip().rstrip("."))
    if scope.startswith("proyecto ") and "dirección" in scope:
        return f"Servicios de {scope}."
    phrases = (
        (r"^tasa\b|^impuesto\b|^fianza\b|^aval\b|^gastos\b", "Importe correspondiente al concepto de"),
        (r"^seguro\b", "Póliza correspondiente al concepto de"),
        (r"^plan\b|^proyecto\b|^informe\b|^planos\b|^reportaje\b", "Elaboración de la documentación relativa a"),
        (r"^licencia\b|^ocupación de vía pública\b|^alta de suministros\b", "Concepto relativo a"),
        (r"^ensayos?\b|^pruebas?\b|^test\b", "Comprobación mediante"),
        (r"^certificad[oa]\b|^certificación\b|^boletines\b", "Documentación correspondiente a"),
        (r"^visitas?\b|^seguimiento\b|^gestión\b|^segregación\b", "Servicio de"),
    )
    for pattern, lead in phrases:
        if re.search(pattern, scope):
            return f"{lead} {scope}."
    if kind == "Mano de obra" and re.match(r"^(oficial|peón|ayudante|encargado|técnico)\b", scope):
        return f"Mano de obra de {scope}."
    if kind == "Maquinaria / medios aux.":
        return f"Uso de maquinaria o medios auxiliares para la partida «{name}»." if re.search(
            r"\b(montaje|desmontaje|transporte|alquiler|retirada|servicio)\b", scope
        ) else f"Utilización de {scope} como medio auxiliar."
    if kind == "Suministro" and not scope.startswith("suministro"):
        return f"Suministro de {scope}."
    if kind == "Solo mano de obra / colocación":
        return f"Mano de obra para la partida «{name}»."
    match = re.match(
        r"^(desmontaje|demolición|retirada|limpieza|protección|reparación|sellado|sustitución|"
        r"colocación|aplicación|ejecución|instalación|montaje|pintura|enfoscado|alicatado|"
        r"impermeabilización|aislamiento|excavación|relleno|refuerzo|replanteo|ensayo|prueba|"
        r"levantamiento|dirección|coordinación|entrega|medición|revisión|formación|"
        r"transporte|acondicionamiento|consolidación|reconstrucción)\b", scope
    )
    if match:
        operation = match[1]
        verb = ("Realización" if operation in {"ensayo", "replanteo", "levantamiento"}
                else "Ejecución")
        if operation in {"ejecución", "dirección", "coordinación", "entrega"}:
            return f"Trabajos de {scope}."
        if operation == "pintura":
            return f"Aplicación de {scope}."
        article = "del" if operation in {"desmontaje", "montaje", "sellado", "enfoscado",
                                         "alicatado", "relleno", "refuerzo", "replanteo",
                                         "ensayo", "levantamiento", "aislamiento", "transporte",
                                         "acondicionamiento"} else "de la"
        return f"{verb} {article} {scope}."
    if chapter in {"19", "20", "21", "29"}:
        return f"Concepto correspondiente a {scope}."
    if kind == "Suministro y ejecución":
        return f"Partida de suministro y ejecución de {scope}."
    return f"Partida correspondiente a {scope}."


def convert_v3(workbook, chapters, digest):
    units = list(read_sheet(workbook, "Unidades", UNIT_COLUMNS))
    if [row[0] for row in units] != UNIT_KEYS:
        raise ValueError("La hoja Unidades no coincide con las unidades del catálogo")
    unit_names = {unit: label for unit, label, _ in units}
    aliases = {unit: {value.strip().casefold() for value in origins.split(",")} for unit, _, origins in units}
    items = []
    seen = set()
    for row in read_sheet(workbook, "Catálogo", V3_COLUMNS):
        code, chapter_code, family, name, desc, kind, unit, labor, materials, equipment, cost, sale, notes, status, original = row
        chapter = chapters.get(chapter_code)
        parts = (labor, materials, equipment)
        has_parts = any(value is not None for value in parts)
        if (
            not chapter or not isinstance(code, str) or not code.startswith(chapter_code + ".")
            or code in seen or family != chapter_code + " " + chapter["name"]
            or not all(isinstance(value, str) and value.strip() for value in (name, kind, desc, original))
            or unit not in unit_names or original.strip().casefold() not in aliases[unit]
            or any(value is not None and not amount(value) for value in (*parts, cost, sale))
            or (notes is not None and not isinstance(notes, str))
            or has_parts != (cost is not None)
            or has_parts and sum(Decimal(str(value or 0)) for value in parts) != Decimal(str(cost))
        ):
            raise ValueError(f"Partida inválida: {code}")
        seen.add(code)
        if notes and OBSOLETE_NOTE.casefold() in notes.casefold():
            notes = re.sub(re.escape(OBSOLETE_NOTE), "", notes, flags=re.IGNORECASE).strip(" .;|\n")
        items.append({
            "code": code, "chapterCode": chapter_code, "chapterOrder": chapter["order"],
            "cat": family, "name": name, "itemType": kind, "tipo": "Partida",
            "unit": STORAGE_UNIT.get(unit, unit), "sourceUnit": original,
            "desc": brief_description(name, desc, kind, unit, unit_names, chapter_code),
            "costBreakdown": dict(zip(("labor", "materials", "equipment"), parts)),
            "cost": cost, "price": sale, "notes": notes or None, "sourceReview": status,
            "currency": "EUR", "costReview": not has_parts,
            "priceStatus": "medicion" if sale is None else "personalizado",
            "catalogImport": digest,
        })
    return items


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
        v3 = "Unidades" in workbook.sheetnames
        items = convert_v3(workbook, chapters, expected) if v3 else []
        seen = set()
        for row in (() if v3 else read_sheet(workbook, "Catálogo", ITEM_COLUMNS)):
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
            or sum(item.get("costReview", item["priceStatus"] == "revisar") for item in items) != 37
            or [chapter["order"] for chapter in ordered] != list(range(1, 30))
            or any(counts[chapter["code"]] != chapter["count"] for chapter in ordered)
        ):
            raise ValueError("El inventario no coincide con los 29 capítulos, 854 partidas y 37 precios a revisar")
        return {
            "version": "es-ES-obra-2026.12.01-3.1" if v3 else "es-ES-obra-2026.12.01-1",
            "locale": "es-ES", "sourceSha256": expected,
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
    print(f"{len(data['chapters'])} capítulos, {len(data['items'])} partidas, 37 por revisar")
