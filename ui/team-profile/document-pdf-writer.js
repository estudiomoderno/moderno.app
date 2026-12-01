import { PDFDocument, PageSizes, concatTransformationMatrix, popGraphicsState, pushGraphicsState, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const points = 72 / 96;
const fonts = ['LiberationSans-Regular', 'LiberationSans-Bold', 'LiberationSerif-Regular'];
let fontFiles;

function color(css) {
  const values = css.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
  if (!values || Number(values[4] ?? 1) === 0) return null;
  return { color: rgb(...values.slice(1, 4).map(n => Number(n) / 255)), opacity: Number(values[4] ?? 1) };
}

function textRuns(node, style) {
  const range = document.createRange();
  const runs = [];
  let active;
  const add = (value, rect) => {
    if (!rect?.width || !rect.height) return;
    if (active && Math.abs(rect.top - active.top) < .5 &&
        (Math.abs(rect.left - active.right) < 1.5 || Math.abs(rect.right - active.left) < 1.5)) {
      active.value += value;
      active.left = Math.min(active.left, rect.left);
      active.right = Math.max(active.right, rect.right);
    } else {
      active = { value, left: rect.left, top: rect.top, right: rect.right, height: rect.height };
      runs.push(active);
    }
  };
  const rects = (start, end) => {
    range.setStart(node, start);
    range.setEnd(node, end);
    return range.getClientRects();
  };
  for (const match of node.data.matchAll(/[^\s]+|[^\S\r\n]+|[\r\n]/gu)) {
    const value = match[0];
    if (/^[\r\n]$/.test(value)) continue;
    const boxes = rects(match.index, match.index + value.length);
    if (boxes.length <= 1) {
      add(/^\s+$/.test(value) && style.whiteSpace === 'normal' ? ' ' : value, boxes[0]);
    } else {
      let start = match.index;
      for (const character of value) {
        add(character, rects(start, start + character.length)[0]);
        start += character.length;
      }
    }
  }
  return runs;
}

function imageBytes(image) {
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export async function makeDocumentPdf(sheets, title, loadImage, active) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title);
  pdf.setCreator('Moderno.app');
  fontFiles ??= Promise.all(fonts.map(async name => {
    const response = await fetch('/brand/document-pdf/' + name + '.ttf');
    if (!response.ok) throw Error('No se pudo cargar la fuente PDF');
    return response.arrayBuffer();
  })).catch(error => { fontFiles = undefined; throw error; });
  const embedded = await Promise.all((await fontFiles).map(bytes => pdf.embedFont(bytes, { subset: true })));
  const images = new Map();
  const probe = document.createElement('div');
  probe.className = 'document-pdf-probe document-pdf-export';
  probe.setAttribute('aria-hidden', 'true');
  document.body.append(probe);
  try {
    for (const sheet of sheets) {
      if (!active()) return null;
      probe.replaceChildren(sheet);
      await Promise.all(Array.from(sheet.querySelectorAll('img'), loadImage));
      if (!active()) return null;
      const page = pdf.addPage(PageSizes.A4);
      const origin = sheet.getBoundingClientRect();
      const left = (page.getWidth() - origin.width * points) / 2;
      const top = page.getHeight() - 13 * 72 / 25.4;
      const x = n => left + (n - origin.left) * points;
      const y = n => top - (n - origin.top) * points;
      if (sheet.classList.contains('pdf-page') && y(origin.bottom) < 12 * 72 / 25.4) {
        const error = Error('El diseño anterior excede el área imprimible');
        error.name = 'LegacyPageOverflow';
        throw error;
      }

      function paintText(node, style) {
        const fill = color(style.color);
        if (!fill) return;
        const serif = /Georgia|Times New Roman/.test(style.fontFamily);
        const font = embedded[serif ? 2 : Number(style.fontWeight) >= 600 ? 1 : 0];
        const size = parseFloat(style.fontSize) * points;
        const ascent = font.heightAtSize(size, { descender: false });
        const fontHeight = font.heightAtSize(size);
        for (const run of textRuns(node, style)) {
          let value = run.value.replace(/\u00ad/g, '').replace(/[\t\u00a0]/g, ' ');
          if (style.textTransform === 'uppercase') value = value.toLocaleUpperCase('es');
          if (style.textTransform === 'lowercase') value = value.toLocaleLowerCase('es');
          if (!value.trim()) continue;
          const width = font.widthOfTextAtSize(value, size);
          if (!width) continue;
          const baseline = y(run.top) - (run.height * points - fontHeight) / 2 - ascent;
          page.pushOperators(pushGraphicsState(), concatTransformationMatrix((run.right - run.left) * points / width, 0, 0, 1, x(run.left), baseline));
          page.drawText(value, { x: 0, y: 0, font, size, ...fill });
          page.pushOperators(popGraphicsState());
        }
      }

      async function paint(node) {
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility !== 'visible' || node.matches('.noprint,[hidden],script,style')) return;
        const box = node.getBoundingClientRect();
        const width = box.width * points;
        const height = box.height * points;
        const base = { x: x(box.left), y: y(box.bottom), width, height };
        const fill = color(style.backgroundColor);
        if (fill && width && height) page.drawRectangle({ ...base, ...fill });
        const edges = [
          ['Top', base.x, base.y + height, width, true],
          ['Bottom', base.x, base.y, width, true],
          ['Left', base.x, base.y, height, false],
          ['Right', base.x + width, base.y, height, false],
        ];
        for (const [edge, startX, startY, length, horizontal] of edges) {
          const thickness = parseFloat(style['border' + edge + 'Width']) * points;
          const border = color(style['border' + edge + 'Color']);
          if (border && thickness && length) page.drawLine({
            start: { x: startX, y: startY },
            end: { x: startX + (horizontal ? length : 0), y: startY + (horizontal ? 0 : length) },
            thickness, ...border,
          });
        }
        if (node instanceof HTMLImageElement && node.naturalWidth && width && height) {
          const key = node.currentSrc || node.src;
          if (!images.has(key)) images.set(key, await pdf.embedPng(imageBytes(node)));
          const image = images.get(key);
          const ratio = Math.min(width / image.width, height / image.height);
          const w = image.width * ratio;
          const h = image.height * ratio;
          page.drawImage(image, {
            x: base.x + (width - w) / 2, y: base.y + (height - h) / 2, width: w, height: h,
            opacity: Number(style.opacity),
          });
          return;
        }
        for (const child of node.childNodes) {
          if (child.nodeType === Node.ELEMENT_NODE) await paint(child);
          if (child.nodeType === Node.TEXT_NODE) paintText(child, style);
        }
      }

      await paint(sheet);
    }
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  } finally {
    probe.remove();
  }
}
