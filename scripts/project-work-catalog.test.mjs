import assert from 'node:assert/strict';
import test from 'node:test';
import catalog from '../app/project-work-catalog.js';
import work from '../app/project-work.js';

test('el catálogo conserva los ocho recuentos del documento de referencia', () => {
  assert.deepEqual(
    catalog.templates.map(({ name, chapters }) => [
      name, chapters.length, chapters.reduce((count, chapter) => count + chapter.items.length, 0),
    ]),
    [
      ['Reforma integral de vivienda', 28, 84],
      ['Reforma de baño', 19, 45],
      ['Reforma de cocina', 18, 52],
      ['Vivienda de obra nueva', 35, 105],
      ['Adecuación de local comercial', 29, 87],
      ['Amueblamiento e interiorismo', 9, 24],
      ['Terrazas, patios y jardines', 14, 36],
      ['Rehabilitación de fachada y cubierta', 13, 34],
    ],
  );
  assert.equal(new Set(catalog.templates.map(({ id }) => id)).size, catalog.templates.length);
});

test('la plantilla de baño conserva los trabajos específicos y no planifica fechas', () => {
  const bathroom = catalog.templates.find(({ id }) => id === 'reforma-de-bano');
  const bathroomChapters = work.template(bathroom.chapters);
  const drainage = bathroomChapters.find(({ name }) => name === 'Red de saneamiento y drenaje');
  const glass = bathroomChapters.find(({ name }) => name === 'Vidriería y espejos');

  assert.deepEqual(drainage.items.map(({ t }) => t), ['Adaptar y probar los desagües de los aparatos sanitarios']);
  assert.deepEqual(glass.items, [{ t: 'Medir y colocar el espejo del lavabo', description: '', done: false, status: 0 }]);
  assert.deepEqual(work.calendarRows({ obraF: bathroomChapters }), []);
});
