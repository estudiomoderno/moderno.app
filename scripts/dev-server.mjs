import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../app/', import.meta.url));
const port = Number(process.env.PORT || 3000);
const previewEnabled = process.argv.slice(2).includes('--preview');
const testHost = 'chsilowzrtumbcofspwv.supabase.co';
const backend = new URL(process.env.SUPABASE_URL || 'https://sin-configurar.invalid');
const anonKey = process.env.SUPABASE_ANON_KEY || '';
let publicKey = anonKey.startsWith('sb_publishable_');
try { const claims=JSON.parse(Buffer.from(anonKey.split('.')[1]||'', 'base64url').toString()); publicKey=claims.role==='anon' && claims.ref===backend.hostname.split('.')[0]; } catch {}
if (backend.protocol!=='https:' || backend.username || backend.password || backend.pathname!=='/' || backend.search || backend.hash || !backend.hostname.endsWith('.supabase.co') || backend.hostname==='cgqtylvaapwbuwqvpjtb.supabase.co' || !publicKey) {
  throw new Error('Configura SUPABASE_URL y una clave pública del proyecto de pruebas en .env. El servidor local no admite producción ni claves administrativas.');
}
const safeBackend=backend.origin;
if(previewEnabled&&backend.hostname!==testHost){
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
const driveSettings = {
  clientId: process.env.MODERNO_GOOGLE_DRIVE_CLIENT_ID,
  apiKey: process.env.MODERNO_GOOGLE_DRIVE_PICKER_KEY,
  appId: process.env.MODERNO_GOOGLE_DRIVE_PROJECT_NUMBER,
  driveId: process.env.MODERNO_GOOGLE_DRIVE_SHARED_DRIVE_ID,
};
const driveEnabled = Object.values(driveSettings).some(Boolean);
if (driveEnabled && (backend.hostname !== testHost ||
    !/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/.test(driveSettings.clientId || '') ||
    !/^AIza[\w-]+$/.test(driveSettings.apiKey || '') ||
    !/^\d+$/.test(driveSettings.appId || '') || !/^[\w-]+$/.test(driveSettings.driveId || ''))) {
  throw Error('Google Drive necesita los cuatro valores de la aplicación de Google y el backend de Moderno Prueba.');
}
const driveConfig = 'window.MODERNO_GOOGLE_DRIVE_CONFIG=Object.freeze(' + JSON.stringify(driveEnabled ? driveSettings : null) + ');';
const connectPolicy = "connect-src 'self' " + safeBackend + ' wss://' + backend.hostname +
  (driveEnabled ? ' https://accounts.google.com https://apis.google.com https://www.googleapis.com https://content.googleapis.com https://docs.google.com https://drive.google.com' : '');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const server = http.createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return;
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.includes('\\') || pathname.split('/').some(p => p.startsWith('.'))) {
      res.writeHead(403); res.end(); return;
    }
    let file = path.resolve(root, '.' + pathname);
    if (file !== path.resolve(root) && !file.startsWith(root)) {
      res.writeHead(403); res.end(); return;
    }
    if (pathname === '/' || !path.extname(pathname)) file = path.join(root, 'index.html');
    let body = await readFile(file);
    if(path.extname(file)==='.html'&&!['/brand/project-notes/frame.html','/brand/project-drive/frame.html','/brand/project-finance-chat/frame.html'].includes(pathname)){
      body=Buffer.from(body.toString()
      .replace('const SUPABASE_URL = "https://auth.moderno.app";', 'const SUPABASE_URL = '+JSON.stringify(safeBackend)+';')
      .replace(/const SUPABASE_ANON_KEY = "[^"]+";/,'const SUPABASE_ANON_KEY = '+JSON.stringify(anonKey)+';')
      .replace(/window\.MODERNO_SECRETARY_CONFIG=Object\.freeze\([^;]+\);/,'window.MODERNO_SECRETARY_CONFIG=Object.freeze('+JSON.stringify(secretaryConfig||{enabled:false})+');')
      .replace('window.MODERNO_GOOGLE_DRIVE_CONFIG=Object.freeze(null);', driveConfig)
      .replace('const LS_KEY="moderno_prod_v1";', 'const LS_KEY='+JSON.stringify('moderno_pruebas_'+backend.hostname.split('.')[0])+';'));
      if(!body.includes('const SUPABASE_URL = '+JSON.stringify(safeBackend)+';') || !body.includes('const LS_KEY='+JSON.stringify('moderno_pruebas_'+backend.hostname.split('.')[0])+';') || !body.includes('window.MODERNO_SECRETARY_CONFIG=Object.freeze('+JSON.stringify(secretaryConfig||{enabled:false})+');') || !body.includes(driveConfig))throw new Error('No se pudo aislar el HTML');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Security-Policy':connectPolicy });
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
