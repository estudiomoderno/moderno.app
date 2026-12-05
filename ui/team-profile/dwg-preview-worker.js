import {
  AttributeDefinition, AttributeFlags, BlockTypeFlags, Color, Dimension, DwgReader, Hatch,
  HatchStyleType, Insert, LayerFlags, NotificationType, Polyline3D, Spline,
  SvgConfiguration, SvgXmlWriter, UnitsType, Viewport, ViewportStatusFlags, XYZ,
} from '@node-projects/acad-ts';

const supportedVersion = /^AC10(?:09|12|14|15|18|21|24|27|32)$/;
const maxEntities = 100000;
const maxSvgLength = 16 * 1024 * 1024;
const maxBlockDepth = 48;
const shapes = new Set(['path','line','polyline','polygon','circle','ellipse','text']);
const types = new Set(['LINE','LWPOLYLINE','POLYLINE','ARC','CIRCLE','ELLIPSE','SPLINE','POINT','TEXT','MTEXT','INSERT','HATCH','DIMENSION','LEADER','SOLID']);
const config = new SvgConfiguration();
config.backgroundColor = new Color(255,255,255);
// ACad-TS passes physical stroke weights to SVG in millimetres. Retain the
// authored weight and use a readable hairline when the file has no weight.
config.getLineWeightValue = weight => Math.max(.18, weight / 100);
let pages, layers, modelEntities, version;

const finite = (...values) => values.every(Number.isFinite);
const canDraw = entity => types.has(entity.objectName) || entity instanceof Dimension;
const externalBlock = block => Boolean(block?.blockEntity?.flags & (BlockTypeFlags.XRef | BlockTypeFlags.XRefOverlay));
const activeViewport = viewport => viewport instanceof Viewport && !viewport.representsPaper &&
  viewport.activeStatus !== 0 && !(viewport.status & ViewportStatusFlags.ViewportOff);
const supportedViewport = viewport => activeViewport(viewport) && !viewport.boundary &&
  !(viewport.status & (ViewportStatusFlags.PerspectiveMode | ViewportStatusFlags.NonRectangularClipping | ViewportStatusFlags.FrontClipping | ViewportStatusFlags.BackClipping)) &&
  finite(viewport.width,viewport.height,viewport.viewHeight,viewport.center.x,viewport.center.y,
    viewport.viewTarget.x,viewport.viewTarget.y,viewport.viewCenter.x,viewport.viewCenter.y) &&
  viewport.width > 0 && viewport.height > 0 && viewport.viewHeight > 0 &&
  Math.abs(viewport.twistAngle) < 1e-8 && Math.abs(viewport.viewDirection.x) < 1e-8 &&
  Math.abs(viewport.viewDirection.y) < 1e-8 && viewport.viewDirection.z > 0;

function checkBlockGraph(record, stack = new Set(), complete = new Map()) {
  if (stack.has(record)) throw Error('El DWG contiene una referencia de bloque circular.');
  if (stack.size >= maxBlockDepth) throw Error('El DWG supera la profundidad de bloques admitida.');
  if (complete.has(record)) {
    if (complete.get(record) + stack.size > maxBlockDepth) throw Error('El DWG supera la profundidad de bloques admitida.');
    return complete.get(record);
  }
  stack.add(record);
  let depth = 1;
  for (const entity of record.entities) {
    if ((entity instanceof Insert || entity instanceof Dimension) && entity.block && !externalBlock(entity.block)) {
      depth = Math.max(depth, 1 + checkBlockGraph(entity.block, stack, complete));
    }
  }
  stack.delete(record);
  complete.set(record, depth);
  return depth;
}

// Use the pinned ACad-TS geometry and its SVG primitives. The adapter supplies
// the frame, coordinate system and visibility rules shared by all layouts.
class PlanSvg extends SvgXmlWriter {
  constructor(hidden = new Set()) {
    super(new ArrayBuffer(0), config);
    this.units = UnitsType.Unitless;
    this.hiddenLayers = hidden;
    this.omitted = new Set();
    this.visits = 0;
    this.geometries = 0;
    this.serial = 0;
    this.captureShapes = false;
    this.onNotification = (_, event) => {
      if (event.notificationType === NotificationType.NotImplemented) {
        this.omitted.add(event.message.match(/^\[([\w]+)\]/)?.[1] || 'entidades sin representación');
      }
    };
  }

  measure(entities, legacy = false) {
    if(legacy){
      this.measuringLegacy=true;
      try{return this._getBlockBoundingBox({entities});}
      finally{this.measuringLegacy=false;}
    }
    // All layers contribute to the fixed frame, including initially hidden ones.
    // Avoid measuring external references or the synthetic paper viewport.
    const drawable = entities.filter(entity =>
      !(entity instanceof Insert && externalBlock(entity.block)) &&
      (!(entity instanceof Viewport) || activeViewport(entity)));
    const measured = drawable.map(entity => {
      if (!['TEXT','MTEXT'].includes(entity.objectName)) return entity;
      const value = entity.plainText ?? entity.value;
      const point = entity.horizontalAlignment ? entity.alignmentPoint : entity.insertPoint;
      const height = entity.height;
      if (!value?.trim() || !finite(point.x,point.y,height) || height <= 0) return entity;
      // ACad-TS does not report standalone text bounds. Allow for fallback fonts.
      const lines = value.split('\n');
      const width = Math.max(...lines.map(line=>line.length)) * height * .8;
      const radius = Math.max(width,height*lines.length);
      const min = new XYZ(point.x-radius,point.y-height*lines.length,point.z);
      const max = new XYZ(point.x+radius,point.y+height*lines.length,point.z);
      return Object.create(entity,{getBoundingBox:{value:()=>({min,max})}});
    });
    return this._getBlockBoundingBox({entities:measured});
  }

  _colorSvg(color) {
    // White drafting ink would vanish against the viewer's white drawing surface.
    const rgb = color?.getRgb();
    return super._colorSvg(!rgb||rgb.every(channel=>channel===255)?Color.black:color);
  }

  _isVisible(entity) {
    if (entity.isInvisible || this.hiddenLayers.has(entity.layer?.name)) return false;
    if (entity.objectName === 'POINT' && entity.layer?.name?.toLowerCase() === 'defpoints' && !this.measuringLegacy) return false;
    if (entity.objectName === 'TEXT') return Boolean(entity.value?.trim());
    if (entity.objectName === 'MTEXT') return Boolean(entity.plainText?.trim());
    return true;
  }

  writeStartElement(name) {
    if (this.captureShapes && shapes.has(name)) this.geometries++;
    super.writeStartElement(name);
  }

  writeEntity(entity, transform) {
    if (++this.visits > 250000) throw Error('El DWG supera el límite de geometría tras expandir sus bloques.');
    if (entity instanceof Viewport) {
      if (activeViewport(entity) && this._isVisible(entity)) this.writeViewport(entity);
      return;
    }
    if (entity instanceof AttributeDefinition && !(entity.flags & AttributeFlags.Constant)) return;
    const outer = this.insertion;
    const layer = outer && entity.layer?.name === '0' ? outer.layer : entity.layer;
    const inheritColor = outer && entity.color?.isByBlock;
    const inheritWeight = outer && entity.lineWeight === -2;
    let item = entity;
    if (layer !== entity.layer || inheritColor || inheritWeight) {
      // A renderer-only view avoids changing the parsed DWG or its layer table.
      item = Object.create(entity, {
        layer: {value:layer},
        getActiveColor: {value:() => inheritColor ? outer.color : entity.color.isByLayer ? layer.color : entity.getActiveColor()},
        getActiveLineWeightType: {value:() => inheritWeight ? outer.weight : entity.lineWeight === -1 ? layer.lineWeight : entity.getActiveLineWeightType()},
        getActiveLineType: {value:() => entity.lineType?.name?.toLowerCase() === 'bylayer' ? layer.lineType : entity.getActiveLineType()},
      });
    }
    if (!this._isVisible(item)) return;
    if (item instanceof Insert) {
      if (!item.block || externalBlock(item.block)) {
        this.omitted.add('referencias externas o bloques sin definición');
        return;
      }
      this.insertion = {layer, color:item.getActiveColor(), weight:item.getActiveLineWeightType()};
      try {
        super.writeEntity(item, transform);
        for (const attribute of item.attributes) {
          if (!attribute.isInvisible && !(attribute.flags & AttributeFlags.Hidden) && attribute.value?.trim()) this._writeText(attribute, transform);
        }
      } finally {
        this.insertion = outer;
      }
    } else if (item instanceof Spline) {
      const points = item.polygonalVertexes(config.arcPoints);
      if (points.length < 2) { this.omitted.add('SPLINE'); return; }
      this.writeStartElement('polyline');
      this._writeEntityHeader(item, transform);
      this.writeAttributeString('points', this._svgPoints(points, transform));
      this.writeAttributeString('fill','none');
      this.writeEndElement();
    } else if (item instanceof Dimension) {
      if(!item.block){this.omitted.add('cotas sin bloque gráfico');return;}
      this.insertion = {layer, color:item.getActiveColor(), weight:item.getActiveLineWeightType()};
      try{super.writeEntity(item,transform);}
      finally{this.insertion=outer;}
    } else {
      super.writeEntity(item, transform);
    }
    if (this._output.length > maxSvgLength) throw Error('El DWG supera el límite de representación vectorial.');
  }

  _writeInsert(insert, transform) {
    // The pinned writer caches some symbols by block identity. Rendering them
    // here lets each insertion keep its own layer visibility and inheritance.
    const matrix = insert.getTransform().matrix;
    this.writeStartElement('g');
    this._writeTransformObj(transform);
    this.writeStartElement('g');
    this.writeAttributeString('transform','matrix('+[matrix.m00,matrix.m10,matrix.m01,matrix.m11,matrix.m03,matrix.m13].join(' ')+')');
    for (const entity of insert.block.entities) this.writeEntity(entity);
    this.writeEndElement();
    this.writeEndElement();
    if (insert.isMultiple) this.omitted.add('repeticiones múltiples de bloques');
  }

  _writeHatch(hatch, transform) {
    if (hatch.isSolid) {
      this.writeStartElement('g');
      if (hatch.style === HatchStyleType.Normal) this.writeAttributeString('fill-rule','evenodd');
      super._writeHatch(hatch, transform);
      this.writeEndElement();
      return;
    }
    const contours = hatch.paths.map(path=>path.getPoints(config.arcPoints)).filter(points=>points.length>=3);
    const d = this._createPath(...contours.map(points=>new Polyline3D(points)));
    let drawn = false;
    for (const line of hatch.pattern.lines) {
      const spacing = Math.abs(line.lineOffset);
      const direction = line.direction, offset = line.lineOffset < 0 ? {x:-line.offset.x,y:-line.offset.y} : line.offset;
      const dashes = line.dashLengths, period = dashes.length ? dashes.reduce((sum,n)=>sum+Math.max(Math.abs(n),.001),0) : spacing;
      if (!d || !finite(spacing,period,line.basePoint.x,line.basePoint.y,line.angle,offset.x,offset.y) || !spacing || !period) continue;
      const id = 'dwg-hatch-' + ++this.serial;
      this.writeStartElement('defs');
      this.writeStartElement('pattern');
      this.writeAttributeString('id',id);
      this.writeAttributeString('patternUnits','userSpaceOnUse');
      this.writeAttributeString('width',period);
      this.writeAttributeString('height',spacing);
      this.writeAttributeString('patternTransform','matrix('+[direction.x,direction.y,offset.x/spacing,offset.y/spacing,
        line.basePoint.x-offset.x/2,line.basePoint.y-offset.y/2].join(' ')+')');
      this.writeStartElement('path');
      this.writeAttributeString('d','M 0 '+ spacing/2+' H '+period);
      this.writeAttributeString('stroke',this._colorSvg(hatch.getActiveColor()));
      this.writeAttributeString('stroke-width',Math.min(spacing/4,config.getLineWeightValue(hatch.getActiveLineWeightType())));
      if (dashes.length) {
        // Start the pattern at the first ink segment, preserving the original phase.
        const firstInk = dashes.findIndex(dash=>dash>=0);
        const phase = dashes.slice(0,firstInk).reduce((sum,dash)=>sum+Math.abs(dash),0);
        const lengths = [...dashes.slice(firstInk), ...dashes.slice(0,firstInk)].map(dash=>Math.max(Math.abs(dash),.001));
        this.writeAttributeString('stroke-dasharray',lengths.join(' '));
        this.writeAttributeString('stroke-dashoffset',-phase);
        if(firstInk<0)this.writeAttributeString('stroke','none');
      }
      this.writeEndElement();
      this.writeEndElement();
      this.writeEndElement();
      this.writeStartElement('path');
      this._writeEntityHeader(hatch,transform,false);
      this.writeAttributeString('d',d);
      if (hatch.style === HatchStyleType.Normal) this.writeAttributeString('fill-rule','evenodd');
      this.writeAttributeString('fill','url(#'+id+')');
      this.writeEndElement();
      drawn = true;
    }
    if (!drawn) this.omitted.add('sombreados de patrón sin geometría válida');
  }

  writeViewport(viewport) {
    if (!supportedViewport(viewport)) {
      this.omitted.add('ventanas de presentación especiales o 3D');
      return;
    }
    const id = 'dwg-viewport-' + ++this.serial;
    this.writeStartElement('defs');
    this.writeStartElement('clipPath');this.writeAttributeString('id',id);
    this.writeStartElement('rect');
    this.writeAttributeString('x', viewport.center.x - viewport.width/2);
    this.writeAttributeString('y', viewport.center.y - viewport.height/2);
    this.writeAttributeString('width',viewport.width);
    this.writeAttributeString('height',viewport.height);
    this.writeEndElement();this.writeEndElement();this.writeEndElement();

    this.writeStartElement('g');this.writeAttributeString('clip-path','url(#'+id+')');
    this.writeStartElement('g');
    this.writeAttributeString('transform','translate('+viewport.center.x+' '+viewport.center.y+') scale('+viewport.height/viewport.viewHeight+
      ') translate('+(-viewport.viewTarget.x-viewport.viewCenter.x)+' '+(-viewport.viewTarget.y-viewport.viewCenter.y)+')');
    const previous = this.hiddenLayers;
    this.hiddenLayers = new Set([...previous,...viewport.frozenLayers.map(layer=>layer.name)]);
    try { for (const entity of modelEntities) this.writeEntity(entity); }
    finally { this.hiddenLayers = previous; }
    this.writeEndElement();this.writeEndElement();
  }

  draw(page) {
    const {x,y,width,height} = page.frame;
    const scale = 2000 / Math.max(width,height);
    this.writeStartElement('svg');
    this.writeAttributeString('xmlns','http://www.w3.org/2000/svg');
    this.writeAttributeString('width',Math.max(1,Math.round(width*scale)));
    this.writeAttributeString('height',Math.max(1,Math.round(height*scale)));
    this.writeAttributeString('viewBox',[x,-(y+height),width,height].join(' '));
    this.writeStartElement('g');this.writeAttributeString('transform','scale(1 -1)');
    this.captureShapes = true;
    for (const entity of page.entities) this.writeEntity(entity);
    this.writeEndElement();this.writeEndElement();
    return this.getOutput();
  }
}

function frame(entities, legacy = false) {
  const {min,max,width,height} = new PlanSvg().measure(entities,legacy);
  if (!finite(min.x,min.y,max.x,max.y,width,height) || legacy && Math.max(width,height)<=0) return null;
  const padding = (Math.max(width,height) || 1) * .02;
  return {x:min.x-padding,y:min.y-padding,width:width+padding*2,height:height+padding*2};
}

function render(pageNumber, hidden) {
  const page = pages[pageNumber-1];
  if (!page) throw Error('Página DWG no válida.');
  const painter = new PlanSvg(new Set(hidden));
  const svg = painter.draw(page);
  if (!painter.geometries) {
    if (!page.hasGeometry && hidden.length) {
      const check = new PlanSvg();
      check.draw(page);
      page.hasGeometry = Boolean(check.geometries);
      if (!page.hasGeometry) for (const omitted of check.omitted) painter.omitted.add(omitted);
    }
    if (!page.hasGeometry) {
      const error = Error('La vista «'+page.name+'» carece de geometría 2D representable.'+
        (painter.omitted.size ? ' Elementos incompatibles: '+[...painter.omitted].slice(0,5).join(', ')+'.' : ''));
      error.code = 'EMPTY_GEOMETRY';
      throw error;
    }
  } else {
    page.hasGeometry = true;
  }
  return {svg, width:page.frame.width, height:page.frame.height,
    notice:!painter.geometries?'La geometría de esta vista está oculta por sus capas.':
      painter.omitted.size?'Vista parcial. Elementos no representados: '+[...painter.omitted].slice(0,5).join(', ')+'.':''};
}

function open(bytes, legacyFrame) {
  version = new TextDecoder().decode(bytes.slice(0,6));
  if (!/^AC\d{4}$/.test(version)) throw Error('El archivo no tiene una cabecera DWG válida.');
  if (!supportedVersion.test(version)) throw Error('La versión DWG '+version+' no es compatible.');
  if (bytes.byteLength<64) throw Error('El archivo DWG está incompleto.');

  const drawing = DwgReader.readFromStream(bytes);
  let count = 0;
  for (const block of drawing.blockRecords) {
    for (const entity of block.entities) {
      if (++count > maxEntities) throw Error('El DWG contiene más de 100.000 entidades.');
    }
  }
  if (!drawing.modelSpace) throw Error('No se pudo leer la tabla de espacios del DWG.');
  modelEntities = [...drawing.modelSpace.entities];
  layers = [...drawing.layers];
  if (layers.length>2000) throw Error('El DWG contiene más de 2.000 capas.');
  const layerInfo = layers.map(layer=>({name:layer.name,visible:layer.isOn&&!(layer.layerFlags&LayerFlags.Frozen)}));
  const layouts = [...(drawing.layouts??[])].filter(layout=>layout.isPaperSpace&&layout.associatedBlock)
    .sort((a,b)=>a.tabOrder-b.tabOrder);
  const candidates = [
    {name:'Modelo',record:drawing.modelSpace,kind:'model'},
    ...layouts.map(layout=>({name:layout.name,record:layout.associatedBlock,kind:'layout'})),
  ];
  const checked = new Map(), seen = new Set();
  pages = [];
  for (const candidate of candidates) {
    const {name,record,kind} = candidate;
    if (seen.has(record)) continue;
    seen.add(record);
    const entities = [...record.entities];
    if (!entities.some(canDraw) && !(modelEntities.some(canDraw)&&entities.some(supportedViewport))) continue;
    checkBlockGraph(record,new Set(),checked);
    const preferredFrame = legacyFrame && kind==='model' ? frame(entities,true) : null;
    const extent = preferredFrame || frame(entities);
    if (extent) pages.push({name,kind,entities,frame:extent,legacyFrame:Boolean(preferredFrame)});
  }
  if (!pages.length) throw Error('El DWG no contiene un espacio modelo o presentación con geometría 2D compatible.');
  if (pages.length>100) throw Error('El DWG supera el límite de 100 vistas.');

  const hidden = layerInfo.filter(layer=>!layer.visible).map(layer=>layer.name);
  let first,empty;
  while (pages.length) {
    try { first = render(1,hidden); break; }
    catch (error) {
      if (error.code !== 'EMPTY_GEOMETRY') throw error;
      empty ??= error;
      pages.shift();
    }
  }
  if (!first) throw empty;
  if (legacyFrame && !pages[0].legacyFrame) {
    first.notice = [first.notice,'No se pudo recuperar el encuadre original de las anotaciones.'].filter(Boolean).join(' ');
  }
  return {layers:layerInfo,pages:pages.map(({name,kind})=>({name,kind})),version,first,legacyFrame:pages[0].legacyFrame};
}

self.onmessage = ({data:{id,bytes,page,hidden,legacyFrame}}) => {
  try {
    self.postMessage({id,...(bytes?open(bytes,legacyFrame):render(page,hidden))});
  } catch (error) {
    self.postMessage({id,error:error instanceof RangeError ?
      'La estructura o la geometría del DWG excede la capacidad del lector.' :
      'No se pudo interpretar el DWG. '+(error?.message||'')});
  }
};
