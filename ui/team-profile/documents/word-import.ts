import { generateJSON } from '@tiptap/core';
import mammoth from 'mammoth/mammoth.browser';
import { extensions } from './editor/extensions';
import { hex, link, raster } from './format';

const allowed = new Set([
  'p', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del',
  'code', 'pre', 'a', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'br', 'hr', 'span', 'mark', 'img', 'div',
]);

function inspectArchive(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  let offset = buffer.byteLength - 22;
  const stop = Math.max(0, offset - 65_535);
  while (offset >= stop && (view.getUint32(offset, true) !== 0x06054b50 || offset + 22 + view.getUint16(offset + 20, true) !== buffer.byteLength)) offset--;
  if (offset < stop) throw Error('El archivo no tiene un formato DOCX válido.');
  const entries = view.getUint16(offset + 10, true);
  let cursor = view.getUint32(offset + 16, true);
  let size = 0;
  let documentFound = false;
  const decoder = new TextDecoder();
  if (entries > 1500) throw Error('El DOCX supera el número de componentes admitido.');
  for (let index = 0; index < entries; index++) {
    if (cursor + 46 > offset || view.getUint32(cursor, true) !== 0x02014b50) throw Error('El DOCX no se pudo leer.');
    size += view.getUint32(cursor + 24, true);
    if (size > 70 * 1024 * 1024) throw Error('El tamaño interno del DOCX supera 70 MB.');
    const length = view.getUint16(cursor + 28, true);
    if (cursor + 46 + length > offset) throw Error('El directorio del DOCX está incompleto.');
    const path = decoder.decode(new Uint8Array(buffer, cursor + 46, length));
    if (path === 'word/document.xml') documentFound = true;
    if (/vbaProject|activeX|embeddings\//i.test(path)) throw Error('El archivo contiene macros u objetos incrustados. Guarda una copia DOCX sin estos elementos.');
    cursor += 46 + length + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
  }
  if (!documentFound) throw Error('No se encontró el contenido de Word en el archivo.');
}

function cleanHtml(html: string, warnings: Set<string>) {
  const fragment = document.createElement('template');
  fragment.innerHTML = html;
  for (const element of [...fragment.content.querySelectorAll('*')]) {
    const tag = element.tagName.toLowerCase();
    if (['script', 'style', 'iframe', 'object', 'embed'].includes(tag)) {
      element.remove();
      warnings.add('Se excluyó contenido activo o externo.');
      continue;
    }
    if (!allowed.has(tag)) {
      element.replaceWith(...element.childNodes);
      warnings.add('Algunos estilos o estructuras se han convertido en texto editable.');
      continue;
    }
    const attrs = new Map([...element.attributes].map(attr => [attr.name, attr.value]));
    for (const attr of [...element.attributes]) element.removeAttribute(attr.name);
    if (tag === 'img') {
      const source = attrs.get('src');
      if (!raster(source)) {
        element.replaceWith(document.createTextNode('[Imagen no importada: consulta el DOCX original]'));
        warnings.add('El editor importa imágenes PNG y JPEG incrustadas. Se conserva el DOCX original para el resto.');
      } else {
        element.setAttribute('src', source);
        if (attrs.get('alt')) element.setAttribute('alt', attrs.get('alt')!);
      }
    }
    if (tag === 'a' && link(attrs.get('href'))) element.setAttribute('href', attrs.get('href')!);
    if (tag === 'a' && !link(attrs.get('href'))) warnings.add('Los enlaces internos o no compatibles se convierten en texto.');
    for (const key of ['rowspan', 'colspan', 'start']) {
      const value = attrs.get(key);
      if (value && /^\d{1,2}$/.test(value) && Number(value) > 0) element.setAttribute(key, value);
    }
    if (tag === 'mark' && hex(attrs.get('data-color'))) element.setAttribute('data-color', attrs.get('data-color')!);
  }
  return fragment.innerHTML;
}

export async function importWord(file: File) {
  if (!/\.docx$/i.test(file.name) || file.size < 22 || file.size > 15 * 1024 * 1024) throw Error('Elige un archivo DOCX de hasta 15 MB.');
  const arrayBuffer = await file.arrayBuffer();
  inspectArchive(arrayBuffer);
  const warnings = new Set([
    'Se convierten los párrafos, títulos, formatos básicos, listas, tablas, enlaces web e imágenes compatibles. Revisa el resultado antes de utilizarlo.',
    'Se utiliza la configuración A4 del editor. La paginación de Word, encabezados, pies, estilos avanzados, referencias, comentarios y control de cambios pueden variar o faltar.',
    'Puedes descargar el DOCX original desde Archivo.',
  ]);
  const result = await mammoth.convertToHtml({ arrayBuffer }, {
    includeDefaultStyleMap: true,
    convertImage: mammoth.images.imgElement(async image => {
      if (!['image/png', 'image/jpeg'].includes(image.contentType)) return { src: '' };
      const data = await image.read('base64');
      if (data.length > 7_000_000) {
        warnings.add('Una imagen supera los 5 MB admitidos por el editor.');
        return { src: '' };
      }
      return { src: 'data:' + image.contentType + ';base64,' + data };
    }),
  });
  const clean = cleanHtml(result.value, warnings);
  for (const message of result.messages) warnings.add(message.message);
  return { content: generateJSON(clean, extensions), warnings: [...warnings] };
}
