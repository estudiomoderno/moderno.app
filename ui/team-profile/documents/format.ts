import type { JSONContent } from '@tiptap/core';

export const alignment = (value: unknown) => value === 'center' || value === 'right' || value === 'justify' ? value : 'left';
export const bounded = (value: unknown, fallback: number, min: number, max: number) => {
  const number = Number(value);
  return value == null || !Number.isFinite(number) ? fallback : Math.min(Math.max(number, min), max);
};
export const points = (millimeters: number) => millimeters * 72 / 25.4;
export const hex = (value: unknown) => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : undefined;
export const link = (value: unknown) => typeof value === 'string' && /^(https?:\/\/|mailto:|tel:)\S+$/i.test(value) ? value : undefined;
export const raster = (source: unknown): source is string => typeof source === 'string' && /^data:image\/(?:png|jpeg);base64,[a-z0-9+/=]+$/i.test(source);

const highlights: Record<string, string> = { yellow: '#fef08a', green: '#bbf7d0', blue: '#bfdbfe', pink: '#fbcfe8', violet: '#ddd6fe' };
export const highlight = (value: unknown) => hex(value) || highlights[String(value)];

export function inline(node: JSONContent) {
  const mark = (type: string) => node.marks?.find(item => item.type === type);
  const style = mark('textStyle')?.attrs;
  const insertion = mark('suggestionInsert');
  const deletion = mark('suggestionDelete');
  return {
    text: node.text ?? '',
    font: ['Arial', 'Georgia', 'Courier New'].includes(style?.fontFamily) ? style?.fontFamily : mark('code') ? 'Courier New' : undefined,
    size: style?.fontSize ? bounded(parseFloat(style.fontSize), 11, 6, 96) : undefined,
    color: hex(style?.color),
    background: highlight(mark('highlight')?.attrs?.color),
    bold: !!mark('bold'), italics: !!mark('italic'), underline: !!mark('underline'), strike: !!mark('strike'),
    href: link(mark('link')?.attrs?.href),
    suggestion: deletion ? { kind: 'delete' as const, attrs: deletion.attrs } : insertion ? { kind: 'insert' as const, attrs: insertion.attrs } : undefined,
  };
}

export async function imageDimensions(source: string) {
  const response = await fetch(source);
  const blob = await response.blob();
  const image = await createImageBitmap(blob);
  const { width, height } = image;
  image.close();
  return { blob, width, height };
}
