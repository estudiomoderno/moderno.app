import { Color, DwgReader, LayerFlags, SvgConfiguration, SvgXmlWriter } from '@node-projects/acad-ts';

const supportedVersion = /^AC10(?:09|12|14|15|18|21|24|27|32)$/;
const maxEntities = 100000;
const maxSvgLength = 16 * 1024 * 1024;
const config = new SvgConfiguration();
config.backgroundColor = new Color(255, 255, 255);
let model, layers, frame, initialVisibility;

function exportDrawing(hidden) {
  for (const layer of layers) {
    layer.isOn = !hidden.has(layer.name);
    layer.layerFlags &= ~LayerFlags.Frozen;
  }

  const writer = new SvgXmlWriter(new ArrayBuffer(0), config);
  writer.writeBlock(model);
  const svg = writer.getOutput();
  if (svg.length > maxSvgLength) throw Error('El DWG es demasiado complejo para la vista del navegador.');
  return svg;
}

function readDrawing(bytes) {
  const version = new TextDecoder().decode(bytes.slice(0, 6));
  if (!supportedVersion.test(version)) throw Error('Esta versión de DWG no es compatible con el visor.');

  const drawing = DwgReader.readFromStream(bytes);
  let count = 0;
  for (const block of drawing.blockRecords) {
    for (const entity of block.entities) {
      if (++count > maxEntities) throw Error('El DWG contiene demasiadas entidades para el visor.');
    }
  }
  if (![...drawing.modelSpace.entities].length) throw Error('El DWG no contiene un dibujo consultable en el espacio modelo.');
  model = drawing.modelSpace;
  layers = [...drawing.layers];
  if (layers.length > 2000) throw Error('El DWG tiene demasiadas capas para el visor.');
  initialVisibility = layers.map(layer => ({
    name: layer.name,
    visible: layer.isOn && !(layer.layerFlags & LayerFlags.Frozen),
  }));

  const allLayers = exportDrawing(new Set());
  const extent = allLayers.match(/\bviewBox="([^"]+)"/)?.[1]?.split(/\s+/).map(Number);
  if (extent?.length !== 4 || !extent.every(Number.isFinite) || Math.max(...extent.slice(2)) <= 0 ||
      !/<(?:path|line|polyline|polygon|circle|ellipse|text|use)\b/.test(allLayers)) {
    throw Error('El DWG no contiene geometría 2D compatible con el visor.');
  }

  // Keep the frame of the original coordinates when individual layers change.
  let [x, y, width, height] = extent;
  const padding = Math.max(width, height) * 0.02;
  x -= padding;
  y -= padding;
  width += padding * 2;
  height += padding * 2;
  const scale = 2400 / Math.max(width, height);
  frame = { viewBox: [x, y, width, height].join(' '), width: Math.ceil(width * scale), height: Math.ceil(height * scale) };

  const hidden = new Set(initialVisibility.filter(layer => !layer.visible).map(layer => layer.name));
  return { layers: initialVisibility, width: frame.width, height: frame.height, svg: image(hidden.size ? exportDrawing(hidden) : allLayers) };
}

function image(svg) {
  return svg.replace(/<svg\b[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    frame.width + '" height="' + frame.height + '" viewBox="' + frame.viewBox + '" transform="scale(1,-1)">');
}

self.onmessage = ({ data: { id, bytes, hidden } }) => {
  try {
    const result = bytes ? readDrawing(bytes) : { svg: image(exportDrawing(new Set(hidden))) };
    self.postMessage({ id, ...result });
  } catch (error) {
    self.postMessage({ id, error: error instanceof RangeError ?
      'El DWG es demasiado complejo para la vista del navegador.' :
      'No se pudo interpretar el DWG. ' + (error?.message || '') });
  }
};
