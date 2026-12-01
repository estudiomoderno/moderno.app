// Prepares an isolated test migration. The SQL must be run only against moderno-pruebas.
import { readFileSync, writeFileSync } from 'node:fs';
import Catalog from '../app/catalog-core.js';

const [backupPath, templatePath, outputPath] = process.argv.slice(2);
if (!backupPath || !templatePath || !outputPath) throw Error('Indica la copia, el catálogo convertido y el fichero SQL de salida');
const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
const template = JSON.parse(readFileSync(templatePath, 'utf8'));
const config = backup.find(block => block.bloque === 'config');
if (!config || backup.some(block => block.estudio_id !== config.estudio_id)) throw Error('La copia debe corresponder a un solo estudio');

const ids = new Set();
function reserve(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, nested] of Object.entries(value)) {
    if (key === 'catId' || key === 'catalogSource' && nested?.id != null) {
      const id = Number(key === 'catId' ? nested : nested.id);
      if (Number.isSafeInteger(id)) ids.add(id);
    }
    reserve(nested);
  }
}
for (const block of backup) reserve(block.contenido);
const study = config.estudio_id;
const next = Catalog.replacement(config.contenido, template, {
  studyId: study, verifiedStudyId: study, firstId: -3000000000001, reservedIds: [...ids],
});
const literal = value => "'" + String(value).replaceAll("'", "''") + "'";
const json = value => literal(JSON.stringify(value)) + '::jsonb';
const delimiter = '$catalog_import$';
if (JSON.stringify([config, next]).includes(delimiter)) throw Error('Elige otro delimitador SQL');
const output = `begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
set local standard_conforming_strings=on;
do $verify_test$ begin
  if (select nombre from public.estudios where id=${literal(study)}) is distinct from 'Estudio ficticio de pruebas' then
    raise exception 'Destino inesperado: se requiere el estudio ficticio de moderno-pruebas';
  end if;
  if (select count(*) from public.miembros where estudio_id=${literal(study)} and rol='admin') <> 1 then
    raise exception 'Se requiere un único administrador ficticio verificado';
  end if;
  perform set_config('request.jwt.claim.sub', (
    select user_id::text from public.miembros where estudio_id=${literal(study)} and rol='admin'
  ), true);
end $verify_test$;
do ${delimiter}
declare
  current_config jsonb;
  current_revision timestamptz;
  target jsonb := ${json(next)};
begin
  select contenido, updated_at into strict current_config, current_revision
    from public.datos_estudio where estudio_id=${literal(study)} and bloque='config';
  if current_config->'catalogSeed' = target->'catalogSeed' then
    return;
  end if;
  if current_revision is distinct from ${literal(config.updated_at)}::timestamptz
    or current_config is distinct from ${json(config.contenido)} then
    raise exception 'La revisión de origen cambió. Vuelve a respaldar y comprobar dependencias' using errcode='PT409';
  end if;
  perform public.app_guardar_lote(${literal(study)}, jsonb_build_array(
    jsonb_build_object('bloque','config','contenido',target,'base',current_revision)
  ));
  if (select contenido from public.datos_estudio where estudio_id=${literal(study)} and bloque='config') is distinct from target then
    raise exception 'El catálogo persistido no coincide con el contenido validado';
  end if;
end ${delimiter};
commit;
`;
writeFileSync(outputPath, output, {mode: 0o600, flag: 'wx'});
