import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const types={js:'text/javascript',mjs:'text/javascript',css:'text/css',html:'text/html',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',ico:'image/x-icon',webp:'image/webp',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',avif:'image/avif',gif:'image/gif',wasm:'application/wasm',json:'application/json'};
const template=fs.readFileSync('historico/gate.php.in','utf8');
const parts=[],index=[];
let total=0,key;
function walk(dir){
 for(const child of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,child.name);
  const rel='/'+path.relative('app',file).split(path.sep).join('/');
  if(child.name.startsWith('.')||child.isSymbolicLink()||/^\/(?:api|auth|storage|backup|private)(\/|$)/i.test(rel))continue;
  if(child.isDirectory()){walk(file);continue}
  const ext=path.extname(file).slice(1).toLowerCase();
  if(!child.isFile()||!Object.hasOwn(types,ext)||ext==='json'||ext==='html'&&rel!=='/index.html')continue;
  let bytes=fs.readFileSync(file);
  if(rel==='/index.html'){
   let html=bytes.toString();
   key=html.match(/const SUPABASE_ANON_KEY = "(sb_publishable_[\w-]+)"/)?.[1];
   assert.ok(key&&html.includes('const SUPABASE_URL = "https://auth.moderno.app"'));
   assert.ok(html.includes('sb.auth.onAuthStateChange('));
   html=html.replace('sb.auth.onAuthStateChange(', "sb.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){fetch('/salir',{method:'POST',keepalive:true}).finally(()=>location.replace('/'))}else if(event==='TOKEN_REFRESHED'&&session){fetch('/acceso',{method:'POST',body:new URLSearchParams({session_token:session.access_token})}).then(r=>{if(r.status!==204)location.replace('/')})}});\n  sb.auth.onAuthStateChange(");
   html=html.replace('<title>Moderno App</title>','<title>Histórico privado · Moderno.app</title>');
   bytes=Buffer.from(html);
  }
  index.push("'"+rel.replaceAll('\\','\\\\').replaceAll("'","\\'")+"' => ["+total+","+bytes.length+",'"+types[ext]+"']");
  total+=bytes.length;parts.push(bytes);
 }
}
walk('app');
assert.ok(key&&index.length>50);
const header=template.trimEnd().replace('@@PUBLISHABLE@@',key).replace('@@INDEX@@',()=> '['+index.join(",\n")+']');
assert.ok(header.endsWith('__halt_compiler();'));
fs.mkdirSync('dist-historico',{recursive:true});
fs.writeFileSync('dist-historico/index.php',Buffer.concat([Buffer.from(header),...parts]));
fs.copyFileSync('historico/apache.conf','dist-historico/.htaccess');
console.log('Recursos empaquetados',parts.length);
