import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const sidebarIcons=['agenda','ajustes','automatizacion','calendario','facturacion','finanzas','integraciones','mail','notificacion','perfil','plugins','productos','proyectos-recientes','servicios','sign-out','soporte','tareas','ver-todos'].map(name=>'brand/sidebar-icons/'+name+'.svg');
const files=['plan-options.js','brand/menu-icons/home.svg','brand/menu-icons/proyectos.svg','brand/menu-icons/workspace.svg','brand/menu-icons/agenda.svg','brand/menu-icons/contabilidad.svg','brand/menu-icons/mail.svg','brand/menu-icons/catalogo.svg','brand/menu-icons/biblioteca.svg','brand/menu-icons/plantillas.svg','brand/menu-icons/tutoriales.svg','brand/menu-icons/documentation.svg',...sidebarIcons,'brand/menu-finish.css','plan-gallery.js','brand/plan-gallery.css','spec-master.js','project-quotes.js','home-map.js','home-map.css','places.js','places-config.json','new-project.js','shopping-export.js','team-invitation.js','studio-login.js','studio-login.css','studio-login-grid.js','brand/login-cover.webp','brand/moderno_app_simbolo_blanco.svg','project-cursors.js','project-cursors.css','save-efficiency.js','private-files.js','pending-recovery.js','pending-archive.js','daily-work.js','shopping-cards.css','settings-ui.js','specifications.js','product-clipper.js','product-clipper.css','brand/illustrations/subir-planos.webp','brand/illustrations/nuevo-producto.webp','brand/illustrations/nueva-estancia.webp','brand/moderno_app_simbolo_negro.svg','calendar-ui.js','brand/calendar-ui.css','calendar-component.js','project-options.js','brand/project-options.css','index.html','page-breadcrumbs.js','brand/page-breadcrumbs.css','brand/finance-ui.css','finance-grid.js','project-workspace.js','brand/project-workspace.css','accounting-report.js','accounting-report.css','project-ui.js','project-documents.js','plan-annotations.js','plan-editor.js','plan-editor.css','brand/icons/plan-viewer/cursors/dusk/sizeall-20.png','brand/icons/plan-viewer/cursors/dusk/crosshair-20.png','brand/icons/plan-viewer/cursors/dusk/person-20.png','brand/icons/plan-viewer/cursors/dusk/ibeam-20.png','brand/icons/plan-viewer/cursors/dusk/hand-20.png','brand/icons/plan-viewer/cursors/dusk/nwpen-20.png','client-portal-site.js','client-portal-site.css','brand/project-ui.css','desktop-shell.js','brand/desktop-shell.css','brand/desktop-project-overview.css','brand/neutral-theme.css','brand/moderno-palette.css','header-presence.js','header-actions.js','brand/header-actions.css','profile-component.js','brand/reui/team-profile.css','brand/reui/font.css','brand/reui/inter-latin-wght-normal.woff2'];
files.push('brand/reui/manrope-variable.woff2','brand/reui/LICENSE-Manrope.txt','brand/project-window-icons/house.svg');
files.push('mail-connections.js','brand/agenda-ui.css','brand/mail-ui.css','brand/mail-icons/gmail.svg','brand/mail-icons/back.svg','brand/mail-icons/icloud.svg','brand/mail-icons/external-mail.svg','brand/mail-icons/compose.svg','brand/mail-icons/inbox.svg','brand/mail-icons/sent.svg','brand/mail-icons/drafts.svg','brand/mail-icons/spam.svg','brand/mail-icons/trash.svg','brand/mail-icons/refresh.svg','brand/mail-icons/settings.svg','brand/agenda-icons/exportar-csv.svg','brand/agenda-icons/exportar-pdf.svg','brand/agenda-icons/importar-contactos.svg','brand/agenda-icons/menu-importar-exportar.svg','contact-todos.svg','contact-proovedores.svg','contact-contratistas.svg','contact-arquitectos.svg','contact-team.svg','cad-viewer.js','brand/icons/plan-viewer/Capas.svg','brand/icons/plan-viewer/Comentar.svg','brand/icons/plan-viewer/Desplazar.svg','brand/icons/plan-viewer/Dibujar.svg','brand/icons/plan-viewer/Flecha.svg','brand/icons/plan-viewer/Medir.svg','brand/icons/plan-viewer/zoom-in.svg','brand/icons/plan-viewer/zoom-out.svg');
files.push('expense-sheet.js','brand/finance-icons/folder-simple-star-light.svg','brand/finance-summary/charts.js','brand/finance-summary/style.css');
files.push('unsaved-changes.js','agenda-grid.js','document-editor.js','document-line-editor.js','quote-product-picker.js','document-pdf.js','brand/document-editor.css',
 'gestoria.js', ...['pdf.js','pdf.worker.js','writer.js','LiberationSans-Regular.ttf','LiberationSans-Bold.ttf','LiberationSerif-Regular.ttf','standard_fonts/LiberationSans-Regular.ttf','wasm/openjpeg.wasm','cmaps/UniJIS-UCS2-H.bcmap'].map(name=>'brand/document-pdf/'+name));
files.push('project-shopping.js','project-studio.js','rayon-plans.js','brand/project-studio.css','project-work-gantt.js','project-work.js','project-work-catalog.js','project-task-detail.js','brand/planos/check-square-offset-light.svg','brand/planos/integraciones/rayon.avif');
files.push('project-notes.js','brand/project-notes/frame.html','brand/project-notes/index.js','brand/project-notes/index.css','brand/project-notes/style.css');
files.push('projects-overview.js','project-management.js','new-project.js','project-insights.js');
files.push('catalog-core.js','catalog-ui.js','catalog-grid.js','catalog.css','product-library.js','library-brands.js');
files.push('router.js','retire-project-trial.js','office-documents.js','brand/office-documents/index.js','brand/office-documents/style.css');
files.push('brand/reui/geist-latin-wght-normal.woff2','brand/reui/LICENSE-Geist.txt','reui-app-shell.js','brand/reui-app-shell.css');
files.push('workspace-views.js','reui-workspace.js','brand/reui-workspace.css');
files.push('reui-shared-surfaces.js','brand/controlled-surfaces.css');
files.push('studio-password.js','studio-onboarding.js','reui-onboarding.js','brand/reui-onboarding.css',
 ...[1,2,3].map(index=>'brand/reui-onboarding-'+index+'.jpg'));
files.push('brand/tasks-identity.css','brand/app-identity.css');
files.push('secretario-corner.js','reui-secretario-corner.js','brand/reui-secretario-corner.css');
files.push('secretario-bridge.js','secretario-ui.js','secretary-feedback.js','brand/secretario.css');
files.push('notification-center.js','brand/notification-center.css');
files.push('settings-ui.js','settings-ui.css','team-settings.js','billing-ui.js','integrations-ui.js','calendar-subscriptions.js');
for(const state of ['espera','pensando','trabajando','terminado','aviso']){
  files.push('brand/secretario/lavanda/'+state+'.webp','brand/secretario/lavanda/'+state+'.png');
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
files.push('brand/favicon-moderno-app.ico');
files.push(...['planos','obra','diario','tareas','listas','notas','conversaciones','archivos']
  .map(tool=>'brand/project-tool-icons/'+tool+'.svg'));
files.push(...['planos','obra','diario','tareas','listas','fin','notas','conversaciones','archivos','compartir']
  .flatMap(tool=>['activo','inactivo'].map(state=>'brand/project-tool-icons/'+tool+'-'+state+'.svg')));
files.push(...['secretario','proyectos','oficina','mail','calendario','tareas']
  .flatMap(tool=>['activo','inactivo'].map(state=>'brand/main-menu-icons/'+tool+'-'+state+'.svg')));
files.push('dwg-preview.js','brand/cad/dwg-preview-worker.js','brand/planos/stack-light.svg','brand/planos/cards-three-light.svg');
const retiredProjectAssets=['example.pdf','host.css','host.js','index.js','native-storage.js','native.html','preview.html','stage.css','stage.js','style.css'];
export async function verifyDirectSignupEndpoint({fetchResource=fetch}={}){
  const origin='https://app.moderno.app';
  const url='https://cgqtylvaapwbuwqvpjtb.supabase.co/functions/v1/alta-directa';
  const options={redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)};
  const preflight=await fetchResource(url,{...options,method:'OPTIONS',headers:{
    Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type',
  }});
  if(preflight.status!==204||preflight.headers.get('access-control-allow-origin')!==origin){
    throw Error('El alta directa no acepta peticiones de Moderno.app (HTTP '+preflight.status+').');
  }
  // The handler rejects the missing device before it can access Auth or the database.
  const response=await fetchResource(url,{...options,method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
  const body=response.status===400?await response.json().catch(()=>null):null;
  if(body?.error!=='input'||response.headers.get('access-control-allow-origin')!==origin){
    throw Error('El alta directa no devolvió la respuesta esperada (HTTP '+response.status+').');
  }
}
export async function verifyPublication({fetchResource=fetch,readResource=name=>readFile(new URL('../app/'+name,import.meta.url)),revision='check'}={}){
  // Fixed public origin and resources, no authentication or arbitrary target URLs.
  const documentChunks=(await readdir(new URL('../app/brand/office-documents/chunks/',import.meta.url)))
    .filter(name=>name.endsWith('.js')).sort().map(name=>'brand/office-documents/chunks/'+name);
  const noteChunks=(await readdir(new URL('../app/brand/project-notes/chunks/',import.meta.url)))
    .filter(name=>/^(?:rich-text-editor|board|whiteboard-canvas|note-export)-[0-9A-Z]+\.js$/.test(name)).sort().map(name=>'brand/project-notes/chunks/'+name);
  const driveAssets=['project-drive.js',...['frame.html','index.js','style.css'].map(name=>'brand/project-drive/'+name)];
  const driveChunks=(await readdir(new URL('../app/brand/project-drive/chunks/',import.meta.url)))
    .filter(name=>name.endsWith('.js')).sort().map(name=>'brand/project-drive/chunks/'+name);
  const projectTools='brand/project-finance-chat/';
  const projectToolChunks=(await readdir(new URL('../app/'+projectTools+'chunks/',import.meta.url)))
    .filter(name=>name.endsWith('.js')).sort().map(name=>projectTools+'chunks/'+name);
  const projectToolAssets=['project-finance.js','project-finance-chat.js','sync-merge.js',
    ...['frame.html','index.js','style.css'].map(name=>projectTools+name)];
  const providerLogos=(await readdir(new URL('../app/brand/integraciones/',import.meta.url)))
    .filter(name=>name.endsWith('.svg')).sort().map(name=>'brand/integraciones/'+name);
  const entries=[...files,...documentChunks,...noteChunks,...driveAssets,...driveChunks,...projectToolAssets,...projectToolChunks,...providerLogos].map(name=>[name,name==='index.html'?'/':'/'+name]);
  entries.push(['index.html','/es/oficina'],['index.html','/es/agenda'],['index.html','/es/documentos'],['index.html','/es/informes'],['index.html','/es/proyectos'],['index.html','/es/presupuestos']);
  for(const section of ['preferencias','cuenta','integraciones','estudio','equipo','facturacion','impuestos'])entries.push(['index.html','/es/ajustes/'+section]);
  for(const [name,publicPath] of entries){
    const label=name==='index.html'&&publicPath!=='/'?publicPath:name;
    const expected=await readResource(name);
    const url=new URL(publicPath,'https://app.moderno.app');url.searchParams.set('publication',revision);
    const response=await fetchResource(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000),headers:{'Cache-Control':'no-cache'}});
    if(!response.ok)throw Error(label+': HTTP '+response.status);
    const actual=new Uint8Array(await response.arrayBuffer());
    if(hash(actual)!==hash(expected))throw Error(label+': el recurso público no coincide con el commit desplegado');
    console.log(label+': contenido público verificado');
  }
  for(const name of retiredProjectAssets){
    const url=new URL('/brand/vista-proyecto/'+name,'https://app.moderno.app');
    url.searchParams.set('publication',revision);
    const response=await fetchResource(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000),headers:{'Cache-Control':'no-cache'}});
    if(![404,410].includes(response.status))throw Error(url.pathname+': el recurso retirado sigue disponible (HTTP '+response.status+')');
    await response.body?.cancel();
    console.log(url.pathname+': retirada pública verificada');
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let failure;
  for(let attempt=1;attempt<=3;attempt++){
    try{
      if(process.argv[2]==='--direct-signup'){
        await verifyDirectSignupEndpoint();
        console.log('Alta directa disponible desde Moderno.app.');
      }else{
        await verifyPublication({revision:process.env.GITHUB_SHA||'check'});
      }
      failure=null;
      break;
    }
    catch(error){failure=error;console.error('Comprobación '+attempt+': '+error.message);if(attempt<3)await new Promise(r=>setTimeout(r,10000));}
  }
  if(failure)process.exitCode=1;
}
