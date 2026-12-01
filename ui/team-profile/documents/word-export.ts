import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, Header, HeadingLevel, ImageRun,
  LevelFormat, Packer, PageNumber, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
  DeletedTextRun, InsertedTextRun, type ParagraphChild,
} from 'docx';
import type { JSONContent } from '@tiptap/core';
import { alignment, bounded, imageDimensions, inline, points, raster } from './format';
import type { OfficeDocument } from './types';

type ExportState = { numbering: { index: number; start: number }[]; changeId: number };

function text(nodes: JSONContent[] | undefined, state: ExportState): ParagraphChild[] {
  return (nodes ?? []).map(node => {
    if (node.type === 'hardBreak') return new TextRun({ break: 1 });
    const style = inline(node);
    const properties = { text: style.text, font: style.font, size: style.size ? style.size * 2 : undefined,
      bold: style.bold || undefined, italics: style.italics || undefined, strike: style.strike || undefined,
      underline: style.underline || style.href ? {} : undefined, color: style.color?.slice(1) || (style.href ? '333333' : undefined),
      shading: style.background ? { fill: style.background.slice(1) } : undefined };
    if (style.suggestion) {
      const { attrs, kind } = style.suggestion;
      const metadata = { ...properties, id: ++state.changeId,
        author: String(attrs?.author || 'Moderno.app').slice(0, 100),
        date: Number.isFinite(Date.parse(attrs?.time)) ? attrs?.time : new Date(0).toISOString(),
      };
      return kind === 'delete' ? new DeletedTextRun(metadata) : new InsertedTextRun(metadata);
    }
    const run = new TextRun(properties);
    return style.href ? new ExternalHyperlink({ link: style.href, children: [run] }) : run;
  });
}

type Block = Paragraph | Table;
type List = { kind: 'numbered' | 'bullet' | 'task'; depth: number; checked?: boolean; reference?: number };
async function blocks(nodes: JSONContent[] | undefined, width: number, height: number, state: ExportState, list?: List): Promise<Block[]> {
  const result: Block[] = [];
  let pageBreakBefore = false;
  const para = (p: ConstructorParameters<typeof Paragraph>[0]) => {
    result.push(new Paragraph({ ...(typeof p === 'string' ? { text: p } : p), pageBreakBefore }));
    pageBreakBefore = false;
  };
  for (const node of nodes ?? []) {
    const attrs = node.attrs ?? {};
    if (node.type === 'pageBreak') {
      if (pageBreakBefore || !result.length) para({});
      pageBreakBefore = true;
    } else if (node.type === 'paragraph' || node.type === 'heading') {
      const children = text(node.content, state);
      if (list?.kind === 'task') children.unshift(new TextRun(list.checked ? '☑ ' : '☐ '));
      para({
        children, alignment: alignment(attrs.textAlign) as typeof AlignmentType[keyof typeof AlignmentType],
        spacing: { after: Math.round(20 * bounded(attrs.spacing, 6, 0, 24)), line: Math.round(240 * bounded(attrs.leading, 1.15, 1, 2)) },
        indent: { left: Math.round(20 * bounded(attrs.indent, 0, 0, 60)) },
        ...(node.type === 'heading' ? { heading: [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][Number(attrs.level || 1) - 1] } : {}),
        ...(list?.kind === 'bullet' ? { bullet: { level: list.depth } } : {}),
        ...(list?.kind === 'numbered' ? { numbering: { reference: 'moderno-list-' + list.reference, level: list.depth } } : {}),
      });
    } else if (node.type === 'image') {
      if (!raster(attrs.src)) throw Error('El documento contiene una imagen no compatible.');
      const picture = await imageDimensions(attrs.src);
      const scale = Math.min(1, width / picture.width, height / picture.height, Number(attrs.width || 480) / picture.width);
      para({ children: [new ImageRun({ data: new Uint8Array(await picture.blob.arrayBuffer()), type: picture.blob.type === 'image/png' ? 'png' : 'jpg',
        transformation: { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) },
        altText: { title: attrs.alt || 'Imagen', description: attrs.alt || '', name: 'Imagen del documento' } })] });
    } else if (node.type === 'table') {
      const rows = node.content ?? [];
      if (pageBreakBefore) para({});
      const cells = await Promise.all(rows.map(async (row, index) => {
        const children = await Promise.all((row.content ?? []).map(async cell => {
          const content = await blocks(cell.content, width, height, state);
          return new TableCell({ children: content.length ? content : [new Paragraph('')],
            columnSpan: cell.attrs?.colspan || undefined, rowSpan: cell.attrs?.rowspan || undefined,
            shading: cell.type === 'tableHeader' ? { fill: 'F1F1F1' } : undefined });
        }));
        return new TableRow({ children, tableHeader: index === 0 && !!children.length && row.content?.every(cell => cell.type === 'tableHeader') });
      }));
      if (cells.length) result.push(new Table({ rows: cells, width: { size: 100, type: WidthType.PERCENTAGE } }));
    } else if (['bulletList', 'orderedList', 'taskList'].includes(node.type ?? '')) {
      const kind = node.type === 'bulletList' ? 'bullet' : node.type === 'orderedList' ? 'numbered' : 'task';
      const depth = list ? Math.min(list.depth + 1, 8) : 0;
      const reference = state.numbering.length + 1;
      if (kind === 'numbered') state.numbering.push({ index: reference, start: Math.max(1, Number(attrs.start || 1)) });
      for (const item of node.content ?? []) {
        const flattened = await blocks(item.content, width, height, state, { kind, depth, reference, checked: !!item.attrs?.checked });
        if (pageBreakBefore) para({});
        result.push(...flattened);
      }
    } else if (node.type === 'blockquote') {
      if (pageBreakBefore) para({});
      result.push(...await blocks(node.content, width, height, state));
    } else if (node.type === 'codeBlock') {
      para({ children: [new TextRun({ text: node.content?.map(item => item.text || '').join('') || '', font: 'Courier New' })] });
    } else if (node.type === 'horizontalRule') {
      para({ border: { bottom: { color: 'A3A3A3', size: 2, style: BorderStyle.SINGLE } } });
    } else throw Error('No se pudo convertir a DOCX un elemento: ' + node.type);
  }
  if (pageBreakBefore) para({});
  return result;
}

export async function exportWord(record: OfficeDocument): Promise<Blob> {
  const { layout } = record;
  const [left, top, right, bottom] = layout.margins.map(mm => Math.round(points(mm) * 20));
  const landscape = layout.orientation === 'landscape';
  const contentWidth = ((landscape ? 16838 : 11906) - left - right) / 15;
  const contentHeight = ((landscape ? 11906 : 16838) - top - bottom) / 15;
  const state: ExportState = { numbering: [], changeId: 0 };
  const children = await blocks(record.content.content, contentWidth, contentHeight, state);
  const doc = new Document({
    title: record.name,
    styles: { default: { document: { run: { font: 'Arial', size: 22 } } } },
    numbering: { config: state.numbering.map(({ index, start }) => ({
      reference: 'moderno-list-' + index,
      levels: Array.from({ length: 9 }, (_, level) => ({
        level, start, format: LevelFormat.DECIMAL, alignment: AlignmentType.LEFT, text: '%' + (level + 1) + '.',
        style: { paragraph: { indent: { left: 420 + level * 300, hanging: 260 } } },
      })),
    })) },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838, orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { left, top, right, bottom, header: 220, footer: 220 } } },
      ...(layout.header ? { headers: { default: new Header({ children: [new Paragraph(layout.header)] }) } } : {}),
      ...(layout.footer || layout.pageNumbers ? { footers: { default: new Footer({ children: [
        new Paragraph(layout.footer), ...(layout.pageNumbers ? [new Paragraph({ alignment: AlignmentType.RIGHT, children: [
          new TextRun({ children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES] }),
        ] })] : []),
      ] }) } } : {}),
      children: children.length ? children : [new Paragraph('')],
    }],
  });
  return Packer.toBlob(doc);
}
