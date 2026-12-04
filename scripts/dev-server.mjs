import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../app/', import.meta.url));
const port = Number(process.env.PORT || 3000);
const previewEnabled = process.argv.slice(2).includes('--preview');
const projectPreviewEnabled = process.argv.slice(2).includes('--vista-proyecto');
const projectPreviewPath = '/es/vista-proyecto';
const projectPreviewRoot = '/brand/vista-proyecto/';
const fixtureShellPath = '/es/pruebas';
const fixtureNativePath = '/es/pruebas/proyecto-demo';
const testHost = 'chsilowzrtumbcofspwv.supabase.co';
const backend = new URL(process.env.SUPABASE_URL || 'https://sin-configurar.invalid');
const anonKey = process.env.SUPABASE_ANON_KEY || '';
let publicKey = anonKey.startsWith('sb_publishable_');
try { const claims=JSON.parse(Buffer.from(anonKey.split('.')[1]||'', 'base64url').toString()); publicKey=claims.role==='anon' && claims.ref===backend.hostname.split('.')[0]; } catch {}
const standaloneProject = projectPreviewEnabled && !process.argv.slice(2).includes('--con-app');
if (backend.protocol!=='https:' || backend.username || backend.password || backend.pathname!=='/' || backend.search || backend.hash || !backend.hostname.endsWith('.supabase.co') || backend.hostname==='cgqtylvaapwbuwqvpjtb.supabase.co' || (!publicKey && !standaloneProject)) {
  throw new Error('Configura SUPABASE_URL y una clave pública del proyecto de pruebas en .env. El servidor local no admite producción ni claves administrativas.');
}
const safeBackend=backend.origin;
if((previewEnabled||projectPreviewEnabled)&&backend.hostname!==testHost){
  throw new Error('La vista previa solo se puede abrir contra Moderno Prueba.');
}
// This is an explicit local test gate. It replaces the published production
// configuration before the HTML is served from localhost.
const secretaryEnabled=process.env.MODERNO_SECRETARY_ENABLED==='true';
if(secretaryEnabled&&backend.hostname!==testHost){
  throw new Error('El Secretario solo se puede activar contra Moderno Prueba.');
}
const secretaryConfig=secretaryEnabled?{
  enabled:true,
  endpoint:safeBackend+'/functions/v1/secretario',
  feedbackEnabled:process.env.MODERNO_SECRETARY_FEEDBACK_ENABLED==='true'
}:null;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const fixtureTables = new Set(['.bcmap','.icc','.ttf','.otf','.json','.jpg','.jpeg','.gif']);
const server = http.createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return;
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.includes('\\') || pathname.split('/').some(p => p.startsWith('.'))) {
      res.writeHead(403); res.end(); return;
    }
    if (standaloneProject && pathname === '/') {
      res.writeHead(302, { Location: fixtureShellPath }); res.end(); return;
    }
    const projectPage = pathname === projectPreviewPath || pathname === projectPreviewPath + '/';
    const projectBundle = pathname.startsWith(projectPreviewRoot);
    const fixtureNative = pathname === fixtureNativePath;
    const fixtureShell = standaloneProject && [fixtureShellPath, fixtureShellPath + '/'].includes(pathname);
    const fixtureApp = fixtureShell || (projectPreviewEnabled && fixtureNative);
    const ext = path.extname(pathname);
    const previewAsset = Boolean(ext && ext !== '.html' && (types[ext] || fixtureTables.has(ext)));
    if ((!projectPreviewEnabled && (projectPage || fixtureNative)) ||
        (standaloneProject && !projectPage && !fixtureApp && !previewAsset && pathname !== projectPreviewRoot + 'preview.html')) {
      res.writeHead(404); res.end(); return;
    }
    let file = path.resolve(root, '.' + pathname);
    if (file !== path.resolve(root) && !file.startsWith(root)) {
      res.writeHead(403); res.end(); return;
    }
    if (fixtureApp) file = path.join(root, 'index.html');
    else if (projectPage) file = path.join(root, projectPreviewRoot, 'preview.html');
    else if (pathname === '/' || !path.extname(pathname)) {
      if (projectBundle || standaloneProject) {
        res.writeHead(404); res.end(); return;
      }
      file = path.join(root, 'index.html');
    }
    let body = await readFile(file);
    const isProjectPreview = projectPage || projectBundle || standaloneProject || fixtureApp;
    if (projectPage || (projectPreviewEnabled && pathname === projectPreviewRoot + 'preview.html')) {
      body=Buffer.from(body.toString().replace('<html lang="es"', '<html data-integrated'+(projectPage?' data-standalone':'')+' lang="es"'));
    }
    if(path.extname(file)==='.html'&&(!isProjectPreview||fixtureApp)){
      const localKey=fixtureApp?'moderno_lienzo_ficticio_'+(fixtureNative?'native':'shell'):'moderno_pruebas_'+backend.hostname.split('.')[0];
      const secretary=fixtureApp?{enabled:false}:(secretaryConfig||{enabled:false});
      body=Buffer.from(body.toString()
      .replace('const SUPABASE_URL = "https://auth.moderno.app";', 'const SUPABASE_URL = '+JSON.stringify(safeBackend)+';')
      .replace(/const SUPABASE_ANON_KEY = "[^"]+";/,'const SUPABASE_ANON_KEY = '+JSON.stringify(fixtureApp?'':anonKey)+';')
      .replace(/window\.MODERNO_SECRETARY_CONFIG=Object\.freeze\([^;]+\);/,'window.MODERNO_SECRETARY_CONFIG=Object.freeze('+JSON.stringify(secretary)+');')
      .replace('const LS_KEY="moderno_prod_v1";', 'const LS_KEY='+JSON.stringify(localKey)+';'));
      if(!body.includes('const SUPABASE_URL = '+JSON.stringify(safeBackend)+';') || !body.includes('const LS_KEY='+JSON.stringify(localKey)+';') || !body.includes('window.MODERNO_SECRETARY_CONFIG=Object.freeze('+JSON.stringify(secretary)+');'))throw new Error('No se pudo aislar el HTML');
      if(fixtureApp){
        const role=fixtureNative?'native':'shell';
        body=Buffer.from(body.toString()
          .replace(/const MAIL_FUNCTION_(URL|ANON_KEY) = "[^"]*";/g, 'const MAIL_FUNCTION_$1 = "";')
          .replace(/<script\b[^>]*\bsrc="https?:[^"]*"[^>]*>\s*<\/script>/gi, '')
          .replace(/<link\b[^>]*\bhref="https?:[^"]*"[^>]*>/gi, '')
          .replace(/@import\s+url\(["']?https?:[^;]+;/gi, '')
          .replace('<html lang="es">','<html lang="es" data-project-fixture="'+role+'">')
          .replace('</head>','<link rel="stylesheet" href="/brand/vista-proyecto/stage.css"></head>')
          .replace(/<\/body>(\s*<\/html>\s*)$/,'<script src="/brand/vista-proyecto/stage.js"></script></body>$1'));
      }
    }
    const csp = fixtureApp
      ? "default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; frame-src 'self' blob:; form-action 'none'; base-uri 'none'"
      : isProjectPreview
      ? "default-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'; form-action 'none'; base-uri 'none'"
      : "connect-src 'self' "+safeBackend+' wss://'+backend.hostname;
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Security-Policy':csp });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' ? 404 : 400); res.end();
  }
});
server.on('error', error => { console.error(`No se pudo arrancar: ${error.message}`); process.exitCode = 1; });
server.listen(port, previewEnabled?'0.0.0.0':'127.0.0.1', () => {
  const address=server.address();
  console.log(`Moderno.app: http://${previewEnabled?address.address:'localhost'}:${address.port} (Ctrl+C para detener)`);
});
