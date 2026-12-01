import pdfMake from 'pdfmake/build/pdfmake';
import vfs from 'pdfmake/build/vfs_fonts';
import type { JSONContent } from '@tiptap/core';
import type { ContentCanvas, ContentImage, ContentOrderedList, ContentStack, ContentTable,
  ContentText, ContentUnorderedList, Decoration, TableCell } from 'pdfmake/interfaces';
import { alignment, bounded, inline, points, raster } from './format';
import type { OfficeDocument } from './types';

pdfMake.addVirtualFileSystem(vfs);
pdfMake.addFonts({
  Arial: { normal: 'Roboto-Regular.ttf', bold: 'Roboto-Medium.ttf', italics: 'Roboto-Italic.ttf', bolditalics: 'Roboto-MediumItalic.ttf' },
  Georgia: { normal: 'Times-Roman', bold: 'Times-Bold', italics: 'Times-Italic', bolditalics: 'Times-BoldItalic' },
  'Courier New': { normal: 'Courier', bold: 'Courier-Bold', italics: 'Courier-Oblique', bolditalics: 'Courier-BoldOblique' },
});

type Block = ContentText | ContentStack | ContentImage | ContentCanvas | ContentTable | ContentUnorderedList | ContentOrderedList;

function inlines(nodes?: JSONContent[]): ContentText[] {
  return (nodes ?? []).map(node => {
    if (node.type === 'hardBreak') return { text: '\n' };
    const s = inline(node);
    const decoration: Decoration[] = [];
    if (s.underline || s.href || s.suggestion?.kind === 'insert') decoration.push('underline');
    if (s.strike || s.suggestion?.kind === 'delete') decoration.push('lineThrough');
    return {
      text: s.text, bold: s.bold || undefined, italics: s.italics || undefined, fontSize: s.size, font: s.font,
      color: s.color || (s.href ? '#333333' : undefined), background: s.suggestion?.kind === 'delete' ? '#fee2e2' : s.suggestion ? '#dcfce7' : s.background, link: s.href,
      decoration: decoration.length ? decoration : undefined,
    };
  });
}

function table(node: JSONContent, space: [number, number]): ContentTable | ContentText {
  const rows = node.content ?? [];
  if (!rows.length) return { text: '' };
  const columns = (rows[0].content ?? []).reduce((count, cell) => count + bounded(cell.attrs?.colspan, 1, 1, 20), 0);
  if (!columns) return { text: '' };
  const grid: TableCell[][] = Array.from({ length: rows.length }, () => Array(columns));
  rows.forEach((row, y) => {
    let x = 0;
    for (const cell of row.content ?? []) {
      while (x < columns && grid[y][x]) x++;
      if (x >= columns) throw Error('La tabla contiene una combinación de celdas que no se pudo exportar.');
      const colSpan = bounded(cell.attrs?.colspan, 1, 1, columns - x);
      const rowSpan = bounded(cell.attrs?.rowspan, 1, 1, rows.length - y);
      grid[y][x] = { stack: blocks(cell.content, [space[0] / columns - 14, space[1]]), colSpan, rowSpan,
        ...(cell.type === 'tableHeader' ? { bold: true, fillColor: '#f1f1f1' } : {}) };
      for (let dy = 0; dy < rowSpan; dy++) {
        for (let dx = 0; dx < colSpan; dx++) {
          if (dx || dy) grid[y + dy][x + dx] = {};
        }
      }
      x += colSpan;
    }
  });
  const header = (rows[0].content ?? []).every(cell => cell.type === 'tableHeader' && Number(cell.attrs?.rowspan || 1) === 1);
  return {
    table: { headerRows: header ? 1 : 0, widths: Array(columns).fill('*'),
      body: grid.map(row => Array.from({ length: columns }, (_, x) => row[x] ?? { text: '' })) },
    layout: { hLineColor: () => '#d4d4d4', vLineColor: () => '#d4d4d4', hLineWidth: () => 0.5,
      vLineWidth: () => 0.5, paddingTop: () => 4, paddingBottom: () => 4 },
    margin: [0, 3, 0, 8],
  };
}

function blocks(nodes: JSONContent[] | undefined, space: [number, number]): Block[] {
  const result: Block[] = [];
  let pageBreak = false;
  function add(item: Block) {
    if (pageBreak) item.pageBreak = 'before';
    pageBreak = false;
    result.push(item);
  }
  for (const node of nodes ?? []) {
    const attrs = node.attrs ?? {};
    if (node.type === 'pageBreak') {
      if (pageBreak || !result.length) add({ text: ' ' });
      pageBreak = true;
    } else if (node.type === 'image') {
      if (!raster(attrs.src)) throw Error('El documento contiene una imagen no compatible.');
      add({ image: attrs.src, fit: [Math.max(30, Math.min(space[0], Number(attrs.width || 480) * .75)), Math.max(30, space[1] - 14)], margin: [0, 0, 0, 8] });
    } else if (node.type === 'paragraph' || node.type === 'heading') {
      const heading = node.type === 'heading';
      add({ text: node.content?.length ? inlines(node.content) : ' ', alignment: alignment(attrs.textAlign),
        margin: [bounded(attrs.indent, 0, 0, 60), heading ? 7 : 0, 0, bounded(attrs.spacing, 6, 0, 24)],
        lineHeight: bounded(attrs.leading, 1.15, 1, 2),
        ...(heading ? { bold: true, fontSize: [19, 16, 13][Number(attrs.level || 1) - 1] ?? 13, headline: true } : {}) });
    } else if (node.type === 'bulletList' || node.type === 'orderedList' || node.type === 'taskList') {
      const items = (node.content ?? []).map(item => ({ stack: [
        ...(node.type === 'taskList' ? [{ text: item.attrs?.checked ? 'Completada' : 'Pendiente', fontSize: 8 }] : []),
        ...blocks(item.content, [space[0] - 16, space[1]]),
      ] }));
      if (items.length) add(node.type === 'orderedList' ? { ol: items, start: Number(attrs.start || 1) } : { ul: items });
    } else if (node.type === 'table') add(table(node, space));
    else if (node.type === 'blockquote') add({ stack: blocks(node.content, space), margin: [16, 3, 0, 3], italics: true, color: '#505050' });
    else if (node.type === 'codeBlock') add({ text: node.content?.map(item => item.text ?? '').join('') || ' ', font: 'Courier New', margin: [0, 3, 0, 6] });
    else if (node.type === 'horizontalRule') add({ canvas: [{ type: 'line', x1: 0, x2: space[0], y1: 3, y2: 3, lineWidth: 0.5, lineColor: '#a3a3a3' }], margin: [0, 3, 0, 9] });
    else throw Error('No se pudo exportar un elemento del documento: ' + node.type);
  }
  if (pageBreak) add({ text: ' ' });
  return result;
}

export async function makePdf(record: OfficeDocument): Promise<Blob> {
  const { layout } = record;
  const margins = layout.margins.map(points) as [number, number, number, number];
  const [left, top, right, bottom] = margins;
  const [width, height] = layout.orientation === 'landscape' ? [841.89, 595.28] : [595.28, 841.89];
  const content = blocks(record.content.content, [width - left - right, height - top - bottom]);
  const pdf = pdfMake.createPdf({
    pageSize: 'A4', pageOrientation: layout.orientation, pageMargins: margins,
    info: { title: record.name },
    defaultStyle: { font: 'Arial', fontSize: 11, color: '#171717' },
    ...(layout.header ? { header: { text: layout.header, fontSize: 9, color: '#555555', margin: [left, 12, right, 0] } } : {}),
    footer: (page: number, total: number) => ({
      columns: [{ text: layout.footer, fontSize: 9 },
        ...(layout.pageNumbers ? [{ text: page + ' / ' + total, alignment: 'right' as const, fontSize: 9, width: 66 }] : [])],
      color: '#555555', margin: [left, 8, right, 0],
    }),
    content: content.length ? content : [{ text: ' ' }],
  });
  return pdf.getBlob();
}
