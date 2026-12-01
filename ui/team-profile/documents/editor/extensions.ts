import { Extension, Node } from '@tiptap/core';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import { Image } from '@tiptap/extension-image';
import { createRichTextExtensions } from './rich-text-extensions';
import { RichTextTable } from './rich-text-table';
import { RichTextChanges } from './rich-text-changes';
import { raster } from '../format';

export const fontChoices = ['Arial', 'Georgia', 'Courier New'];
const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  parseHTML() { return [{ tag: 'div[data-page-break]' }]; },
  renderHTML() { return ['div', { 'data-page-break': 'true', role: 'separator', 'aria-label': 'Salto de página' }]; },
});

const InlineImage = Image.extend({
  parseHTML() {
    return [{ tag: 'img[src]', getAttrs(element) {
      return raster(element.getAttribute('src')) ? null : false;
    } }];
  },
}).configure({ allowBase64: true, inline: false });

const ParagraphLayout = Extension.create({
  name: 'paragraphLayout',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        leading: {
          default: null,
          parseHTML: element => Number(element.style.lineHeight) || null,
          renderHTML: attrs => [1, 1.15, 1.5, 2].includes(attrs.leading) ? { style: 'line-height:' + attrs.leading } : {},
        },
        spacing: {
          default: 6,
          parseHTML: element => Math.max(0, Math.min(24, parseInt(element.style.marginBottom, 10) || 0)),
          renderHTML: attrs => ({ style: 'margin-bottom:' + Math.max(0, Math.min(24, Number(attrs.spacing) || 0)) + 'pt' }),
        },
        indent: {
          default: 0,
          parseHTML: element => Math.max(0, Math.min(60, parseInt(element.style.marginLeft, 10) || 0)),
          renderHTML: attrs => ({ style: 'margin-left:' + Math.max(0, Math.min(60, Number(attrs.indent) || 0)) + 'pt' }),
        },
      },
    }];
  },
});

export const extensions = [
  ...createRichTextExtensions({ placeholder: 'Escribe aquí tu documento' }),
  RichTextTable, TextStyle, Color, FontFamily, FontSize, InlineImage, PageBreak, ParagraphLayout,
  RichTextChanges.configure({ now: () => new Date().toISOString() }),
];

export function readImage(blob: Blob): Promise<string> {
  if (!['image/jpeg', 'image/png'].includes(blob.type) || blob.size > 5 * 1024 * 1024) {
    return Promise.reject(Error('Elige una imagen PNG o JPEG de hasta 5 MB.'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error('No se pudo leer la imagen.'));
    reader.onload = () => raster(reader.result) ? resolve(reader.result) : reject(Error('Imagen no compatible.'));
    reader.readAsDataURL(blob);
  });
}
