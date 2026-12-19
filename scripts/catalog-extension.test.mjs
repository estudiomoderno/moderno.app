import test from 'node:test';
import assert from 'node:assert/strict';
import { extendServices } from './catalog-extension.mjs';
import Catalog from '../app/catalog-core.js';

function fixture() {
  const catalog = Array.from({length: 854}, (_, n) => ({
    id: n + 1, code: 'base-' + n, name: 'Ficticia ' + n, price: n + 1, cost: n, cat: 'Origen', tipo: 'Partida',
  }));
  const config = {
    catalog, catalogSeed: {version:'base', studyId:'test'}, catalogArchive: [{id:-3000000000001}],
    docs: [{lines:[{catId:1, price:80}]}],
  };
  const additions = Array.from({length:155}, (_, n) => {
    const chapterCode = n < 69 ? '30' : '31';
    return {
      chapterCode, code: chapterCode + '.' + String(n < 69 ? n + 1 : n - 68).padStart(3, '0'),
      cat: n < 69 ? '30 Interiorismo' : '31 Arquitectura', subcat:'Grupo', name:'Servicio ' + n, desc:'Descripción',
      unit:'h', price:null, cost:null, priceStatus:'revisar', tipo:'Servicio',
    };
  });
  const references = Object.fromEntries(catalog.slice(0, 24).map(({code}, i) =>
    [code, i < 6 ? ['30 Interiorismo', '31 Arquitectura'] : ['31 Arquitectura']]));
  const workbook = {version:'es-ES-servicios-30-31-v1', sourceSha256:'fixture',
    baseCodes:catalog.map(item => item.code), additions, references};
  return {config, workbook};
}
const opts = {studyId:'test', reservedIds:[-3000000000002]};
test('service extension only appends missing records and reuses shared IDs in both chapters', () => {
  const {config, workbook} = fixture();
  config.catalog.push({...workbook.additions[0], id:900, price:140, cost:45});
  const before = structuredClone(config);
  const expanded = extendServices(config, workbook, opts);
  assert.deepEqual(config, before);
  assert.deepEqual(expanded.catalog.slice(0,855), before.catalog);
  assert.deepEqual(expanded.docs, before.docs);
  assert.deepEqual(expanded.catalogArchive, before.catalogArchive);
  assert.equal(expanded.catalog[855].id, -3000000000003);
  assert.equal(expanded.catalog.length, 1009);
  assert.equal(new Set(expanded.catalog.map(row => row.code)).size, 1009);
  assert.equal(new Set(expanded.catalog.map(row => row.id)).size, 1009);
  const {sharedChapters} = expanded.catalogSeed;
  const rows = family => Catalog.search(expanded.catalog, {family, sharedChapters});
  assert.equal(rows('30 Interiorismo').length, 69 + 6);
  assert.equal(rows('31 Arquitectura').length, 86 + 24);
  assert.equal(rows('30 Interiorismo')[0], rows('31 Arquitectura')[0]);
  assert.equal(Catalog.search(expanded.catalog, {q:'Grupo'}).length, 155);
  const last = expanded.catalog.at(-1);
  assert.throws(() => Catalog.catalogLines(expanded.catalog,[{id:last.id}],[]), /precio de venta/);
  const [line] = Catalog.catalogLines(expanded.catalog,[{id:last.id, unitPrice:130}],[]);
  assert.equal(line.price,130);
  assert.equal(last.price,null);
  last.price = 85;
  last.cost = 30;
  last.code = 'código editado';
  expanded.catalog[855].archived = true;
  const edited = structuredClone(expanded);
  assert.deepEqual(extendServices(expanded,workbook,opts), edited);
});
test('service extension refuses a different study, duplicates, incomplete source and unexpected pricing', () => {
  const {config, workbook} = fixture();
  assert.throws(() => extendServices(config, workbook, {studyId:'other'}), /estudio/);
  for (const change of [
    w => { w.additions[0].price = 0; },
    w => { w.additions[1].code = w.additions[0].code; },
    w => { w.references['base-0'] = ['Desconocido']; },
  ]) {
    const bad = structuredClone(workbook);
    change(bad);
    assert.throws(() => extendServices(config, bad, opts));
  }
  assert.throws(() => extendServices({...config,catalog:config.catalog.slice(1)}, workbook, opts), /Faltan/);
  assert.throws(() => extendServices({...config,catalog:[...config.catalog,config.catalog[0]]},workbook,opts),/duplicado/);
});
