// Append the private workbook's service chapters to the existing study catalog.
// Neither prices nor descriptions from the 854 historical workbook rows are applied.
import Catalog from '../app/catalog-core.js';

export function extendServices(config, workbook, {studyId, reservedIds = []}) {
  const seed = config.catalogSeed;
  if (!studyId || seed?.studyId !== studyId) throw Error('Verifica el estudio y su catálogo de origen');
  const {version, sourceSha256, baseCodes, additions, references} = workbook;
  if (version !== 'es-ES-servicios-30-31-v1' || !sourceSha256 ||
      new Set(baseCodes).size !== 854 || additions.length !== 155 ||
      new Set([...baseCodes, ...additions.map(item => item.code)]).size !== 1009 ||
      Object.keys(references).length !== 24) throw Error('Inventario de servicios incorrecto');
  // Do not resurrect archived rows or undo renames on a repeated import.
  if (seed.serviceExtension?.version === version) return config;
  if (seed.serviceExtension) throw Error('Hay otra ampliación en el catálogo, revisa su versión');
  const catalog = config.catalog.slice();
  const byCode = new Map();
  const ids = new Set([...reservedIds, ...(config.catalogArchive || []).map(item => item.id)].map(String));
  for (const item of catalog) {
    ids.add(String(item.id));
    if (item.archived || item.tipo === 'Producto' || !item.code) continue;
    const code = Catalog.norm(item.code);
    if (byCode.has(code)) throw Error('Código duplicado en el estudio: ' + code);
    byCode.set(code, item);
  }
  if (baseCodes.some(code => !byCode.has(code))) throw Error('Faltan códigos del catálogo de origen');
  const sharedChapters = {...seed.sharedChapters};
  for (const [code, chapters] of Object.entries(references)) {
    const original = byCode.get(code);
    if (!original || !chapters.length || chapters.some(name => !['30 Interiorismo','31 Arquitectura'].includes(name))) {
      throw Error('Referencia inválida: ' + code);
    }
    sharedChapters[original.id] = chapters;
  }
  let id = -3000000000001;
  for (const item of additions) {
    if (item.tipo !== 'Servicio' || !['30','31'].includes(item.chapterCode) ||
        !item.code.startsWith(item.chapterCode + '.') || !item.name || !item.desc || !item.unit || !item.subcat ||
        item.price !== null || item.cost !== null || item.priceStatus !== 'revisar') {
      throw Error('Servicio inválido: ' + item.code);
    }
    if (byCode.has(item.code)) continue;
    while (ids.has(String(id))) id--;
    catalog.push({...item, id: id--, brand: 'both'});
  }
  return {...config, catalog, catalogSeed: {...seed, sharedChapters, serviceExtension: {version, sourceSha256}}};
}
