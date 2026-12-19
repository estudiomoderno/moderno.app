import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {verifyDirectSignupEndpoint,verifyPublication} from './verify-app-publication.mjs';

const settingsAssets=['settings-ui.js','settings-ui.css','team-settings.js','billing-ui.js','integrations-ui.js','calendar-subscriptions.js'];
const settingsEntries=['preferencias','cuenta','integraciones','estudio','equipo','facturacion','impuestos'].map(section=>'/es/ajustes/'+section);
const favicon='brand/favicon-moderno-app.ico';
const expectedAssets=[
 ...settingsAssets,favicon,
 'brand/reui/manrope-variable.woff2','brand/reui/LICENSE-Manrope.txt','brand/project-window-icons/house.svg',
 'router.js','office-documents.js','brand/office-documents/index.js','brand/office-documents/style.css',
 'studio-password.js',
 'secretario-corner.js','reui-secretario-corner.js','brand/reui-secretario-corner.css',
 'studio-onboarding.js','reui-onboarding.js','brand/reui-onboarding.css',
 ...[1,2,3].map(index=>'brand/reui-onboarding-'+index+'.jpg'),
 'reui-app-shell.js','brand/reui-app-shell.css',
 'workspace-views.js','reui-workspace.js','brand/reui-workspace.css',
 'reui-shared-surfaces.js','brand/controlled-surfaces.css',
 'brand/tasks-identity.css','brand/app-identity.css',
 'brand/reui/geist-latin-wght-normal.woff2','brand/reui/LICENSE-Geist.txt',
 'secretario-bridge.js','secretario-ui.js','secretary-feedback.js','brand/secretario.css',
 'notification-center.js','brand/notification-center.css',
 ...['espera','pensando','trabajando','terminado','aviso'].flatMap(state=>['webp','png'].map(ext=>'brand/secretario/lavanda/'+state+'.'+ext)),
 'expense-sheet.js','brand/finance-icons/folder-simple-star-light.svg','brand/finance-summary/charts.js','brand/finance-summary/style.css',
 'agenda-grid.js','catalog-core.js','catalog-ui.js','catalog-grid.js','catalog.css','product-library.js','library-brands.js','rayon-plans.js','project-work-catalog.js',
 'mail-connections.js','brand/agenda-ui.css','brand/mail-ui.css','brand/mail-icons/gmail.svg','brand/mail-icons/back.svg','brand/mail-icons/icloud.svg','brand/mail-icons/external-mail.svg','brand/mail-icons/compose.svg','brand/mail-icons/inbox.svg','brand/mail-icons/sent.svg','brand/mail-icons/drafts.svg','brand/mail-icons/spam.svg','brand/mail-icons/trash.svg','brand/mail-icons/refresh.svg','brand/mail-icons/settings.svg','brand/agenda-icons/exportar-csv.svg','brand/agenda-icons/exportar-pdf.svg','brand/agenda-icons/importar-contactos.svg','brand/agenda-icons/menu-importar-exportar.svg','contact-todos.svg','contact-proovedores.svg','contact-contratistas.svg','contact-arquitectos.svg','contact-team.svg','brand/sidebar-icons/soporte.svg',
 ...['sizeall-20','crosshair-20','person-20','ibeam-20','hand-20','nwpen-20'].map(name=>'brand/icons/plan-viewer/cursors/dusk/'+name+'.png'),
 'brand/menu-finish.css',
 ...['home','proyectos','workspace','agenda','contabilidad','mail','catalogo','biblioteca','plantillas','tutoriales','documentation'].map(name=>'brand/menu-icons/'+name+'.svg'),
 ...['agenda','ajustes','automatizacion','calendario','facturacion','finanzas','integraciones','mail','notificacion','perfil','plugins','productos','proyectos-recientes','servicios','sign-out','soporte','tareas','ver-todos'].map(name=>'brand/sidebar-icons/'+name+'.svg'),
 'unsaved-changes.js','document-editor.js','document-pdf.js','gestoria.js','brand/document-pdf/pdf.js','brand/document-pdf/pdf.worker.js','brand/document-pdf/writer.js','brand/document-editor.css','plan-gallery.js','brand/plan-gallery.css','spec-master.js','project-quotes.js','home-map.js','home-map.css','places.js','places-config.json','new-project.js','shopping-export.js','team-invitation.js','studio-login.js','studio-login.css','studio-login-grid.js','brand/login-cover.webp','brand/moderno_app_simbolo_blanco.svg','private-files.js','pending-recovery.js','pending-archive.js','daily-work.js','shopping-cards.css','settings-ui.js','specifications.js','product-clipper.js','product-clipper.css','brand/illustrations/subir-planos.webp','brand/illustrations/nuevo-producto.webp','brand/illustrations/nueva-estancia.webp','brand/moderno_app_simbolo_negro.svg','calendar-ui.js','brand/calendar-ui.css','calendar-component.js','page-breadcrumbs.js','brand/page-breadcrumbs.css','brand/finance-ui.css','finance-grid.js','project-options.js','brand/project-options.css','profile-component.js','brand/reui/team-profile.css','brand/reui/font.css','brand/reui/inter-latin-wght-normal.woff2','header-presence.js','header-actions.js','brand/header-actions.css','brand/neutral-theme.css','brand/moderno-palette.css','cad-viewer.js','brand/icons/plan-viewer/Capas.svg','brand/icons/plan-viewer/Comentar.svg','brand/icons/plan-viewer/Dibujar.svg','brand/icons/plan-viewer/Flecha.svg','brand/icons/plan-viewer/Medir.svg','brand/icons/plan-viewer/zoom-in.svg','brand/icons/plan-viewer/zoom-out.svg','index.html','project-workspace.js','brand/project-workspace.css','accounting-report.js','accounting-report.css','plan-editor.css','client-portal-site.js','client-portal-site.css','brand/project-ui.css','desktop-shell.js','brand/desktop-shell.css','brand/desktop-project-overview.css'
];
const appEntries=['/','/es/oficina','/es/agenda','/es/documentos','/es/informes','/es/proyectos','/es/presupuestos',...settingsEntries];
const appAssetName=pathname=>appEntries.includes(pathname)?'index.html':pathname.slice(1);

test('publication checks every public entry/module with no credentials and a fixed host',async()=>{
 const seen=[];
 await verifyPublication({readResource:async name=>Buffer.from(name),revision:'fictional-revision',fetchResource:async(url,options)=>{
  assert.equal(url.hostname,'app.moderno.app');assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');assert.equal(url.searchParams.get('publication'),'fictional-revision');
  seen.push(url.pathname);
  if(url.pathname.startsWith('/brand/vista-proyecto/'))return new Response(null,{status:404});
  return new Response(appAssetName(url.pathname));
 }});
 const chunks=(await readdir(new URL('../app/brand/office-documents/chunks/',import.meta.url))).filter(name=>name.endsWith('.js'));
 const notesChunks=(await readdir(new URL('../app/brand/project-notes/chunks/',import.meta.url))).filter(name=>/^(?:rich-text-editor|board|whiteboard-canvas|note-export)-[0-9A-Z]+\.js$/.test(name));
 const notesFiles=['/project-notes.js',...['frame.html','index.js','index.css','style.css'].map(name=>'/brand/project-notes/'+name)];
 const driveAssets=['/project-drive.js',...['frame.html','index.js','style.css'].map(name=>'/brand/project-drive/'+name)];
 const driveChunks=(await readdir(new URL('../app/brand/project-drive/chunks/',import.meta.url))).filter(name=>name.endsWith('.js'));
 assert.ok(driveAssets.every(name=>seen.includes(name)));
 assert.ok(driveChunks.length&&driveChunks.every(name=>seen.includes('/brand/project-drive/chunks/'+name)));
 assert.ok(chunks.some(name=>name.startsWith('office-editor-')));
 assert.ok(['rich-text-editor','board','whiteboard-canvas','note-export'].every(prefix=>notesChunks.some(name=>name.startsWith(prefix+'-'))));
 const toolRoot='/brand/project-finance-chat/';
 const tools=['/project-finance.js','/project-finance-chat.js','/sync-merge.js',
  ...['frame.html','index.js','style.css'].map(name=>toolRoot+name)];
 const toolChunks=(await readdir(new URL('../app'+toolRoot+'chunks/',import.meta.url))).filter(name=>name.endsWith('.js'));
 assert.ok(tools.every(name=>seen.includes(name)));
 assert.ok(toolChunks.length&&toolChunks.every(name=>seen.includes(toolRoot+'chunks/'+name)));
 const providerLogos=(await readdir(new URL('../app/brand/integraciones/',import.meta.url))).filter(name=>name.endsWith('.svg'));
 assert.ok(['google-drive.svg','dropbox.svg','onedrive.svg'].every(name=>providerLogos.includes(name)));
 assert.ok(providerLogos.every(name=>seen.includes('/brand/integraciones/'+name)));
 const projectIcons=['planos','obra','diario','tareas','listas','notas','conversaciones','archivos'];
 assert.ok(projectIcons.every(tool=>seen.includes('/brand/project-tool-icons/'+tool+'.svg')));
 const toolStates=[...projectIcons,'fin','compartir'].flatMap(tool=>['activo','inactivo'].map(state=>`${tool}-${state}`));
 assert.ok(toolStates.every(icon=>seen.includes('/brand/project-tool-icons/'+icon+'.svg')));
 const mainMenuIcons=['secretario','proyectos','oficina','mail','calendario','tareas']
   .flatMap(tool=>['activo','inactivo'].map(state=>`${tool}-${state}`));
 assert.ok(mainMenuIcons.every(icon=>seen.includes('/brand/main-menu-icons/'+icon+'.svg')));
 assert.equal(seen.length,236+settingsAssets.length+appEntries.length+chunks.length+notesFiles.length+notesChunks.length+driveAssets.length+driveChunks.length+tools.length+toolChunks.length+providerLogos.length+projectIcons.length+toolStates.length+mainMenuIcons.length);
 assert.ok(seen.includes('/expense-sheet.js'));
 assert.ok(seen.includes('/document-line-editor.js')&&seen.includes('/quote-product-picker.js'));
 assert.ok(seen.includes('/es/presupuestos'));
 assert.ok(notesFiles.every(name=>seen.includes(name)));
 assert.ok(notesChunks.every(name=>seen.includes('/brand/project-notes/chunks/'+name)));
 assert.ok(seen.includes('/project-task-detail.js'));
 assert.ok(seen.includes('/project-shopping.js'));
 assert.ok(seen.includes('/brand/planos/check-square-offset-light.svg'));
 assert.ok(seen.includes('/brand/planos/integraciones/rayon.avif'));
 assert.ok(seen.includes('/brand/cad/dwg-preview-worker.js'));
 assert.ok(seen.includes('/dwg-preview.js'));
 assert.ok(seen.includes('/project-work-gantt.js'));
 assert.ok(seen.includes('/project-work.js'));
 assert.ok(seen.includes('/projects-overview.js'));
 assert.ok(seen.includes('/project-management.js'));
 assert.ok(seen.includes('/new-project.js'));
 assert.ok(seen.includes('/project-insights.js'));
 assert.ok(seen.includes('/retire-project-trial.js'));
 assert.ok(expectedAssets.every(name=>seen.includes(name==='index.html'?'/':'/'+name)));
 assert.ok(settingsEntries.every(entry=>seen.includes(entry)));
 assert.ok(chunks.every(name=>seen.includes('/brand/office-documents/chunks/'+name)));
 assert.ok(seen.includes('/es/oficina'));
 assert.ok(seen.includes('/es/agenda'));
 assert.ok(seen.includes('/es/documentos'));
 assert.ok(seen.includes('/es/informes'));
 assert.ok(seen.includes('/es/proyectos'));
 assert.ok(seen.includes('/brand/vista-proyecto/native.html'));
 assert.ok(seen.includes('/brand/vista-proyecto/preview.html'));
});

test('HTTP success cannot disguise an old entry, login proxy, or changed asset',async()=>{
 await assert.rejects(verifyPublication({readResource:async()=>Buffer.from('expected'),fetchResource:async()=>new Response('old or intermediary page')}),/no coincide/);
 await assert.rejects(verifyPublication({readResource:async()=>Buffer.from('expected'),fetchResource:async()=>new Response('missing',{status:404})}),/HTTP 404/);
});

test('publication fails if the old project trial is still served',async()=>{
 await assert.rejects(verifyPublication({
  readResource:async name=>Buffer.from(name),
  fetchResource:async url=>url.pathname.startsWith('/brand/vista-proyecto/')&&!url.pathname.endsWith('/native.html')
   ? new Response(null,{status:404})
   : new Response(appAssetName(url.pathname)),
 }),/native\.html: el recurso retirado sigue disponible/);
});

test('the direct signup deployment probe uses no real account and requires the actual handler response',async()=>{
 const origin='https://app.moderno.app';
 const headers={'Access-Control-Allow-Origin':origin};
 const methods=[];
 await verifyDirectSignupEndpoint({fetchResource:async(url,options)=>{
  assert.equal(url,'https://cgqtylvaapwbuwqvpjtb.supabase.co/functions/v1/alta-directa');
  assert.equal(options.credentials,'omit');
  assert.equal(options.headers.Origin,origin);
  methods.push(options.method);
  if(options.method==='OPTIONS')return new Response(null,{status:204,headers});
  assert.equal(options.body,'{}');
  return Response.json({error:'input'},{status:400,headers});
 }});
 assert.deepEqual(methods,['OPTIONS','POST']);
 await assert.rejects(verifyDirectSignupEndpoint({fetchResource:async()=>new Response(null,{status:204})}),/no acepta peticiones/);
 await assert.rejects(verifyDirectSignupEndpoint({fetchResource:async(_url,{method})=>method==='OPTIONS'
  ? new Response(null,{status:204,headers})
  : new Response('Bad Request',{status:400,headers}),
 }),/no devolvió la respuesta esperada/);
});
