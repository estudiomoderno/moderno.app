// Run from the repository with Node 24 and Docker. All services are disposable.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { registerHooks, createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';

const repo = new URL('../', import.meta.url);
const temporary = await mkdtemp(resolve(tmpdir(), 'moderno-quick-test-'));
const namespace = `moderno-quick-${process.pid}`;
const database = `${namespace}-db`;
const auth = `${namespace}-auth`;
const storage = `${namespace}-storage`;
const rest = `${namespace}-rest`;
const password = 'isolated-local-test-only';
const jwtSecret = 'supabase-isolated-quick-capture-fixture-secret-only';
const databaseUrl = `postgres://postgres:${password}@${database}:5432/postgres?sslmode=disable`;
const restUrl = `postgres://authenticator:${password}@${database}:5432/postgres?sslmode=disable`;
const actorStudy = randomUUID();
const otherStudy = randomUUID();
const fixtureProductUrl = 'https://shop.example.com/fixture-chair';
const imagePaths = ['front.webp', 'side.webp', 'back.webp'];
const sourceImage = new Map(await Promise.all(imagePaths.map(async (name, index) => {
  const file = ['nueva-estancia.webp', 'subir-planos.webp', 'nuevo-producto.webp'][index];
  return [new URL(name, fixtureProductUrl).href, await readFile(new URL(`app/brand/illustrations/${file}`, repo))];
})));
const sourceFetches = [];
const coverUploads = [];
let failNextCommit = false;

function docker(args, input) {
  return execFileSync('docker', args, { input, encoding: 'utf8' }).trim();
}
function run(name, image, port, variables) {
  const environment = Object.entries(variables).flatMap(([key, value]) => ['-e', `${key}=${value}`]);
  docker(['run', '-d', '--name', name, '--network', namespace,
    ...(port ? ['-p', `127.0.0.1::${port}`] : []), ...environment, image]);
}
function pg(sql, variables = {}) {
  const args = Object.entries(variables).flatMap(([key, value]) => ['-v', `${key}=${value}`]);
  return docker(['exec', '-i', database, 'psql', '-XAtq', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', ...args], sql);
}
function address(name, port) {
  const published = docker(['port', name, `${port}/tcp`]);
  assert.match(published, /^127\.0\.0\.1:\d+$/);
  return `http://${published}`;
}
function jwt(role) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ role, iss: 'supabase', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${claims}.${createHmac('sha256', jwtSecret).update(claims).digest('base64url')}`;
}
const credentials = { anon: jwt('anon'), service_role: jwt('service_role') };
const services = new Map();
const gateway = createServer((incoming, outgoing) => {
  const match = [...services].find(([prefix]) => incoming.url.startsWith(`${prefix}/`) || incoming.url === prefix);
  if (!match) { outgoing.writeHead(404).end(); return; }
  const [prefix, service] = match;
  const destination = new URL(incoming.url.slice(prefix.length) || '/', service);
  if (destination.origin !== service) { outgoing.writeHead(400).end(); return; }
  if (prefix === '/rest/v1' && destination.pathname === '/rpc/clipper_absorber' && failNextCommit) {
    failNextCommit = false;
    incoming.resume();
    outgoing.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({
      code: 'fixture_commit_unavailable', message: 'Simulated interruption before the save transaction',
    }));
    return;
  }
  if (prefix === '/storage/v1' && incoming.method === 'POST' && destination.pathname.endsWith('/cover') && destination.pathname.startsWith('/object/archivos/')) {
    coverUploads.push(destination.pathname);
  }
  const forward = request(destination, { method: incoming.method, headers: { ...incoming.headers, host: destination.host } }, response => {
    outgoing.writeHead(response.statusCode, response.headers);
    response.pipe(outgoing);
  });
  forward.on('error', () => outgoing.writeHead(502).end());
  incoming.pipe(forward);
});
async function awaitService(name, route) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try { if ((await fetch(route(), { signal: AbortSignal.timeout(1500) })).ok) return; } catch { /* warming up */ }
    await pause(250);
  }
  throw Error(`${name} did not start:\n${docker(['logs', '--tail=10', name])}`);
}
async function sql(path) { return readFile(new URL(path, repo), 'utf8'); }
function between(source, first, last) {
  const start = source.indexOf(first);
  const end = source.indexOf(last, start);
  assert.ok(start !== -1 && end > start, `Fixture SQL sections missing: ${first}`);
  return source.slice(start, end);
}

try {
  execFileSync('npm', ['install', '--prefix', temporary, '--no-package-lock', '--ignore-scripts', '--no-audit', '--no-fund', '@supabase/supabase-js@2.57.4'], { stdio: 'inherit' });
  await new Promise(resolve => gateway.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${gateway.address().port}`;
  docker(['network', 'create', namespace]);
  run(database, 'postgres:17-alpine', null, { POSTGRES_PASSWORD: password });
  let databaseReady = false;
  for (let attempt = 0; attempt < 60 && !databaseReady; attempt++) {
    try {
      docker(['exec', database, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']);
      databaseReady = true;
    } catch { await pause(250); }
  }
  assert.ok(databaseReady, 'Disposable PostgreSQL did not start');
  pg(`create role anon nologin noinherit;
    create role authenticated nologin noinherit;
    create role service_role nologin noinherit bypassrls;
    create role authenticator noinherit login password '${password}';
    grant anon, authenticated, service_role to authenticator;
    create schema auth;
    alter role postgres set search_path to auth,public;
    grant usage on schema auth to anon,authenticated,service_role;
    create function auth.uid() returns uuid language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
        nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
    $$;
    create table public.estudios(id uuid primary key);
    create table public.miembros(user_id uuid, estudio_id uuid not null references public.estudios, rol text, primary key(user_id,estudio_id));
    create table public.datos_estudio(estudio_id uuid not null references public.estudios,bloque text,contenido jsonb,updated_at timestamptz default now(),primary key(estudio_id,bloque));
    alter table public.datos_estudio enable row level security;`);
  run(auth, 'supabase/gotrue:v2.184.0', 9999, {
    GOTRUE_API_HOST: '0.0.0.0', GOTRUE_API_PORT: '9999', API_EXTERNAL_URL: `${origin}/auth/v1`,
    GOTRUE_SITE_URL: origin, GOTRUE_DB_DRIVER: 'postgres', GOTRUE_DB_DATABASE_URL: databaseUrl,
    GOTRUE_JWT_SECRET: jwtSecret, GOTRUE_JWT_ADMIN_ROLES: 'service_role', GOTRUE_JWT_AUD: 'authenticated',
    GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true',
    GOTRUE_MAILER_AUTOCONFIRM: 'true',
  });
  run(storage, 'supabase/storage-api:v1.98.7', 5000, {
    DATABASE_URL: databaseUrl, AUTH_JWT_SECRET: jwtSecret, ANON_KEY: credentials.anon,
    SERVICE_KEY: credentials.service_role, STORAGE_PUBLIC_URL: origin, FILE_SIZE_LIMIT: '5242880',
    STORAGE_BACKEND: 'file', FILE_STORAGE_BACKEND_PATH: '/tmp/moderno-capture-storage',
    GLOBAL_S3_BUCKET: 'capture-fixture', TENANT_ID: 'capture-fixture', REGION: 'local', ENABLE_IMAGE_TRANSFORMATION: 'false',
  });
  services.set('/auth/v1', address(auth, 9999));
  services.set('/storage/v1', address(storage, 5000));
  await Promise.all([
    awaitService(auth, () => `${origin}/auth/v1/health`),
    awaitService(storage, () => `${origin}/storage/v1/status`),
  ]);
  const roles = await sql('SQL/permisos-roles.sql');
  const portal = await sql('SQL/portales-filtrados.sql');
  const collaborator = await sql('SQL/permisos-colaboradores.sql');
  pg(between(roles, 'create or replace function public.app_rol_usuario', '-- Lista explícita'));
  pg(between(roles, 'create or replace function public.app_ruta_storage', 'drop policy if exists gestoria_lectura_pdf'));
  pg(between(portal, 'create or replace function public.portal_campos', 'create or replace function public.portal_filtrar'));
  pg(between(collaborator, 'create or replace function public.app_colaborador_filtrar', '-- Combina únicamente campos visibles.'));
  pg(await sql('SQL/permisos-archivos.sql'));
  pg(`grant usage on schema storage to anon, authenticated, service_role;
    grant select on storage.buckets, storage.objects to anon, authenticated;
    grant all on all tables in schema storage to service_role;
    grant usage, select on all sequences in schema storage to service_role;
    insert into storage.buckets(id,name,public) values ('archivos','archivos',false);
    create policy fixture_member_read on storage.objects for select to authenticated using
      (bucket_id='archivos' and public.app_archivo_roles(name,'leer'));`);
  pg(await sql('SQL/productos-entrantes.sql'));
  pg(await sql('supabase/migrations/20261215094500_clipper_listas_pendientes.sql'));
  if (process.argv[2]) pg(await readFile(resolve(process.argv[2]), 'utf8'));
  run(rest, 'postgrest/postgrest:v14.3', 3000, {
    PGRST_DB_URI: restUrl, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: jwtSecret,
  });
  services.set('/rest/v1', address(rest, 3000));
  await awaitService(rest, () => `${origin}/rest/v1`);
  const require = createRequire(resolve(temporary, 'package.json'));
  const library = pathToFileURL(require.resolve('@supabase/supabase-js')).href;
  const { createClient } = await import(library);
  const clientFor = key => createClient(origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
  async function signUp(email) {
    const user = clientFor(credentials.anon);
    const { data, error } = await user.auth.signUp({ email, password: 'Fictitious-L0cal-Password!' });
    assert.ifError(error);
    assert.ok(data.session?.access_token);
    const claims = await user.auth.getClaims(data.session.access_token);
    assert.ifError(claims.error);
    assert.equal(claims.data?.claims?.role, 'authenticated');
    return data.session;
  }
  const owner = await signUp('capture-owner@example.invalid');
  const member = await signUp('capture-member@example.invalid');
  const stranger = await signUp('capture-stranger@example.invalid');
  const oldPath = `${actorStudy}/documents/legacy.webp`;
  const legacy = { id: 'existing', name: 'Producto anterior', img: `storage://archivos/${oldPath}`, files: [] };
  const oldFile = [...sourceImage.values()][0];
  const service = clientFor(credentials.service_role);
  const legacyUpload = await service.storage.from('archivos').upload(oldPath, oldFile, { contentType: 'image/webp' });
  assert.ifError(legacyUpload.error);
  const initialProjects = [{ id: 'project', name: 'Proyecto ficticio', rooms: [
    { id: 'room', name: 'Lista ficticia', sections: [{ id: 'section', name: 'General', items: [legacy] }] },
  ] }];
  pg(`insert into public.estudios values (:'study'), (:'other');
    insert into public.miembros values (:'owner',:'study','admin'), (:'member',:'study','colaborador'), (:'stranger',:'other','admin');
    insert into public.datos_estudio(estudio_id,bloque,contenido) values
      (:'study','config','{"wsOrder":["cm"]}'), (:'study','proyectos',:'projects'),
      (:'study','compras',:'oldLibrary'), (:'study','presupuestos','{"quotes":[{"id":"legacy-quote","total":52.25}]}');`,
  { study: actorStudy, other: otherStudy, owner: owner.user.id, member: member.user.id, stranger: stranger.user.id,
    projects: JSON.stringify(initialProjects), oldLibrary: JSON.stringify([legacy]) });
  const smoke = await service.storage.from('archivos').download(oldPath);
  assert.ifError(smoke.error);
  assert.deepEqual(Buffer.from(await smoke.data.arrayBuffer()), oldFile);
  const publicFile = await fetch(`${origin}/storage/v1/object/public/archivos/${oldPath}`);
  assert.ok(publicFile.status >= 400, 'Private fixture bucket exposed the uploaded object');
  console.log('PASS: real GoTrue sessions, PostgREST and private Supabase Storage with a real upload and download');
  if (!process.argv[2]) { console.log('Stack smoke check only. Pass the quick-capture migration path to exercise the Edge actions.'); }
  else {
    const shopPage = `<html><head><link rel="canonical" href="${fixtureProductUrl}"><script type="application/ld+json">${JSON.stringify({
      '@type': 'Product', name: 'Silla ficticia', url: fixtureProductUrl, sku: 'FIXTURE-123',
      image: [...sourceImage.keys()], offers: { '@type': 'Offer', price: '125.00', priceCurrency: 'EUR', valueAddedTaxIncluded: true },
    })}</script></head></html>`;
    globalThis.fixtureStore = async url => {
      sourceFetches.push(url);
      if (url === fixtureProductUrl) return { url, bytes: Buffer.from(shopPage), headers: { 'content-type': 'text/html' } };
      if (!sourceImage.has(url)) throw Error('Unexpected external call: ' + url);
      return { url, bytes: sourceImage.get(url), headers: { 'content-type': 'image/webp' } };
    };
    let edge;
    const env = { SUPABASE_URL: origin, SUPABASE_ANON_KEY: credentials.anon,
      SUPABASE_SERVICE_ROLE_KEY: credentials.service_role, CLIPPER_TEST_ORIGINS: origin };
    globalThis.Deno = { env: { get: key => env[key] }, serve: handler => { edge = handler; } };
    const entry = new URL('supabase/functions/product-clipper/index.ts', repo);
    const hooks = registerHooks({
      resolve(specifier, context, next) {
        return next(specifier === 'npm:@supabase/supabase-js@2.57.4' ? library : specifier, context);
      },
      load(url, context, next) {
        const source = next(url, context);
        if (url !== entry.href) return source;
        const original = 'Deno.serve(createHandler({allowedOrigins:origins,';
        const text = String(source.source);
        assert.ok(text.includes(original), 'Edge handler fixture injection point changed');
        return { ...source, source: text.replace(original, 'Deno.serve(createHandler({fetchPage:globalThis.fixtureStore,allowedOrigins:origins,') };
      },
    });
    try { await import(entry.href); } finally { hooks.deregister(); }
    assert.equal(typeof edge, 'function');
    async function call(body, session = owner) {
      const response = await edge(new Request(`${origin}/functions/v1/product-clipper`, {
        method: 'POST', headers: { origin, 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(body),
      }));
      return { status: response.status, data: await response.json() };
    }
    const records = (block, study = actorStudy) => JSON.parse(pg('select contenido from public.datos_estudio where estudio_id=:\'study\' and bloque=:\'block\';', { study, block }));
    const objects = id => pg(`select name from storage.objects where bucket_id='archivos' and name like :\'prefix\' order by name;`, { prefix: `${actorStudy}/clipper/${id}/%` }).split('\n').filter(Boolean);
    const revision = { confirmed: true, name: 'Silla confirmada', category: 'Mobiliario', unit: 'ud', useSourcePrice: false };
    const capture = (id, destination, mode) => call({ action: 'capture', id, mode, studyId: actorStudy, url: fixtureProductUrl, destination });
    const projectsItems = () => records('proyectos')[0].rooms[0].sections[0].items;
    const oldBudget = records('presupuestos');
    const oldLibrary = records('compras');
    const destination = { kind: 'lista', projectId: 'project', roomId: 'room', sectionId: 'section' };
    const id = randomUUID();
    const fetchCount = sourceFetches.length;
    const started = await capture(id, destination, 'cover-only');
    assert.equal(started.status, 200, JSON.stringify(started.data));
    assert.deepEqual(sourceFetches.slice(fetchCount), [fixtureProductUrl], 'Capture must not load the gallery before first paint');
    const review = await call({ action: 'read', id });
    assert.equal(review.status, 200, JSON.stringify(review.data));
    assert.equal(review.data.captura.images.length, 3);
    assert.deepEqual(objects(id), [], 'No object may be written during previews');
    assert.deepEqual(projectsItems(), [legacy]);
    assert.equal((await call({ action: 'read', id }, stranger)).status, 404);
    for (const [index, image] of review.data.captura.images.entries()) {
      const preview = await call({ action: 'preview', id, imageId: image.id });
      assert.equal(preview.status, 200, JSON.stringify(preview.data).slice(0, 100));
      assert.match(preview.data.src, /^data:image\/webp;base64,/);
      assert.deepEqual(Buffer.from(preview.data.src.split(',')[1], 'base64'), [...sourceImage.values()][index]);
    }
    assert.deepEqual(objects(id), [], 'Browsing all three previews must not store any of them');
    const selected = review.data.captura.images[2].id;
    const selectedBytes = [...sourceImage.values()][2];
    const confirmBody = { action: 'confirm', id, revision: { ...revision, primaryImage: selected } };
    failNextCommit = true;
    const interrupted = await call(confirmBody);
    assert.notEqual(interrupted.status, 200);
    assert.equal(failNextCommit, false, 'The fixture must interrupt the database write once');
    assert.deepEqual(projectsItems(), [legacy]);
    assert.deepEqual(objects(id), [`${actorStudy}/clipper/${id}/cover`]);
    const confirmed = await call(confirmBody);
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.data));
    const item = projectsItems().find(item => item.id === confirmed.data.itemId);
    assert.ok(item);
    assert.equal(item.name, revision.name);
    const [stored] = objects(id);
    assert.deepEqual(objects(id), [`${actorStudy}/clipper/${id}/cover`]);
    assert.equal(item.img, `storage://archivos/${stored}`);
    assert.equal(item.files.length, 1);
    assert.equal(item.files[0].data, item.img);
    assert.ok(!('images' in item.capture), 'Saved quick products must not retain preview candidates');
    const bytes = await service.storage.from('archivos').download(stored);
    assert.ifError(bytes.error);
    assert.deepEqual(Buffer.from(await bytes.data.arrayBuffer()), selectedBytes);
    const authorized = await call({ action: 'file', path: stored });
    assert.equal(authorized.status, 200, JSON.stringify(authorized.data));
    assert.equal(new URL(authorized.data.url).origin, origin);
    const signed = await fetch(authorized.data.url);
    assert.equal(signed.status, 200);
    assert.deepEqual(Buffer.from(await signed.arrayBuffer()), selectedBytes);
    assert.equal((await call({ action: 'file', path: stored }, member)).status, 200);
    assert.equal((await call({ action: 'file', path: stored }, stranger)).status, 403);
    const denied = await fetch(`${origin}/storage/v1/object/public/archivos/${stored}`);
    assert.ok(denied.status >= 400);
    const retried = await call(confirmBody);
    assert.equal(retried.status, 200, JSON.stringify(retried.data));
    assert.equal(retried.data.itemId, item.id);
    assert.deepEqual(objects(id), [stored]);
    assert.deepEqual(projectsItems(), [legacy, item]);
    assert.equal(coverUploads.filter(path => path.includes(`/${id}/`)).length, 1);
    console.log('PASS: choosing the third photo stores only that photo in a private object; retry keeps its item and object; stranger and public read rejected');

    const cancelledId = randomUUID();
    assert.equal((await capture(cancelledId, destination, 'cover-only')).status, 200);
    assert.equal((await call({ action: 'cancel', id: cancelledId })).status, 200);
    assert.deepEqual(objects(cancelledId), []);
    assert.deepEqual(projectsItems(), [legacy, item]);
    assert.notEqual((await call({ action: 'confirm', id: cancelledId, revision })).status, 200);
    const abandoned = randomUUID();
    assert.equal((await capture(abandoned, destination, 'cover-only')).status, 200);
    const abandonedReview = await call({ action: 'read', id: abandoned });
    failNextCommit = true;
    const abandonedCommit = await call({ action: 'confirm', id: abandoned,
      revision: { ...revision, primaryImage: abandonedReview.data.captura.images[0].id } });
    assert.notEqual(abandonedCommit.status, 200);
    assert.equal(failNextCommit, false);
    assert.equal(objects(abandoned).length, 1);
    assert.equal((await call({ action: 'cancel', id: abandoned })).status, 200);
    assert.deepEqual(objects(abandoned), [], 'Cancel must remove an upload from the interrupted save');
    assert.deepEqual(projectsItems(), [legacy, item]);
    assert.deepEqual(records('compras'), oldLibrary);
    assert.deepEqual(records('presupuestos'), oldBudget);
    const unchangedLegacy = await service.storage.from('archivos').download(oldPath);
    assert.ifError(unchangedLegacy.error);
    assert.deepEqual(Buffer.from(await unchangedLegacy.data.arrayBuffer()), oldFile);
    console.log('PASS: cancelled capture writes zero objects or products and does not change library, budget or existing bytes');
  }
} finally {
  gateway.closeAllConnections();
  await new Promise(resolve => gateway.close(resolve));
  try { docker(['rm', '-fv', rest, storage, auth, database]); } catch { /* containers can be absent after a setup failure */ }
  try { docker(['network', 'rm', namespace]); } catch { /* network may not have been created */ }
  await rm(temporary, { recursive: true, force: true });
}
