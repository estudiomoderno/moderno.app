import {readFile, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export const projectDemoAsset = 'brand/vista-proyecto/native.html';
export const projectDemoCsp = "default-src 'self'; connect-src 'none'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; frame-src 'self' blob:; form-action 'none'; base-uri 'none'";

export function projectDemoPage(source, role = 'native') {
  if (role !== 'native' && role !== 'shell') throw new Error('Rol de Vista proyecto desconocido');
  const substitutions = [
    [/<html lang="es">/, `<html lang="es" data-project-fixture="${role}">`],
    [/const SUPABASE_URL = "[^"]*";/, 'const SUPABASE_URL = "https://moderno-demo.invalid";'],
    [/const SUPABASE_ANON_KEY = "[^"]*";/, 'const SUPABASE_ANON_KEY = "";'],
    [/const MAIL_FUNCTION_URL = "[^"]*";/, 'const MAIL_FUNCTION_URL = "";'],
    [/const MAIL_FUNCTION_ANON_KEY = "[^"]*";/, 'const MAIL_FUNCTION_ANON_KEY = "";'],
    [/window\.MODERNO_SECRETARY_CONFIG=Object\.freeze\([^;]+\);/, 'window.MODERNO_SECRETARY_CONFIG=Object.freeze({"enabled":false});'],
    [/const LS_KEY="moderno_prod_v1";/, `const LS_KEY="moderno_lienzo_ficticio_${role}";`],
    [/<\/body>(\s*<\/html>\s*)$/, '<script src="/brand/vista-proyecto/stage.js?v=5"></script></body>$1'],
  ];
  if (role === 'native') {
    substitutions.push([/<head>/, `<head>
<meta http-equiv="Content-Security-Policy" content="${projectDemoCsp}">
<meta name="robots" content="noindex, nofollow">
<script src="/brand/vista-proyecto/native-storage.js?v=5"></script>`]);
    substitutions.push([/<\/head>/, '<link rel="stylesheet" href="/brand/vista-proyecto/stage.css?v=5"></head>']);
  }
  let html = source;
  for (const [pattern, replacement] of substitutions) {
    if (!pattern.test(html)) throw new Error('No se pudo aislar el HTML de Vista proyecto: ' + pattern);
    html = html.replace(pattern, replacement);
  }
  return html.replace(/<script\b[^>]*\bsrc="https?:[^\"]*"[^>]*>\s*<\/script>/gi, '')
    .replace(/<link\b[^>]*\bhref="https?:[^\"]*"[^>]*>/gi, '')
    .replace(/@import\s+url\(["']?https?:[^;]+;/gi, '');
}

export async function readProjectDemoPage(role) {
  return projectDemoPage(await readFile(new URL('../app/index.html', import.meta.url), 'utf8'), role);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.argv[2]) throw new Error('Indica el archivo de salida para Vista proyecto.');
  await writeFile(process.argv[2], await readProjectDemoPage());
}
