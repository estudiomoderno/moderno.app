import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import postcss from 'postcss';
import { parseHTML } from 'linkedom';

const dir=fileURLToPath(new URL('.',import.meta.url)),repo=path.resolve(dir,'../..');
const run=(cmd,args)=>{const p=spawnSync(cmd,args,{cwd:dir,encoding:'utf8'});if(p.status!==0)throw Error(p.stderr||p.stdout);return p.stdout;};
await build({entryPoints:[path.join(dir,'render.tsx')],outfile:path.join(dir,'.render.mjs'),bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',alias:{'@/components':path.join(dir,'vendor/components'),'@/lib':path.join(dir,'vendor/lib')}});
const rendered=JSON.parse(run(process.execPath,['.render.mjs']));
const {document}=parseHTML('<html><body>'+rendered.page+'</body></html>');
const one=selector=>{const el=document.querySelector(selector);if(!el)throw Error('Block contract changed: '+selector);return el;};
const attr=(el,values)=>{for(const [k,v] of Object.entries(values))el.setAttribute(k,v);return el;};
// Discard SSR resource hints; all finished-product assets are served locally.
document.querySelectorAll('link[rel="preload"]').forEach(el=>el.remove());
const layout=document.body.firstElementChild;layout.classList.add('studio-login-layout');
const surface=one('[data-auth-surface]');attr(surface,{class:surface.className+' studio-login-panel','aria-label':'Inicio de sesión'});
const heading=one('h1');heading.textContent='Iniciar sesión';heading.dataset.loginCopy='title';
const subtitle=heading.nextElementSibling;subtitle.textContent='Te damos la bienvenida a Moderno.app.';subtitle.dataset.loginCopy='welcome';
const logo=heading.parentElement.previousElementSibling;
logo.outerHTML='<img class="studio-login-wordmark" src="/brand/modernoapp-grafito.svg?v=351" alt="Moderno.app" width="166" height="28">';
const form=one('form');attr(form,{id:'lgAlt',onsubmit:'event.preventDefault();sbMailLogin()'});
const email=one('#auth-1-identifier');attr(email,{id:'lgEmail',name:'email',type:'email',autocomplete:'username',inputmode:'email',autocapitalize:'none',spellcheck:'false',placeholder:'tu@estudio.com',required:''});
attr(one('label[for="auth-1-identifier"]'),{for:'lgEmail','data-login-copy':'email'}).textContent='Correo electrónico';
email.closest('[data-slot="field"]').classList.add('studio-login-field');
const password=one('#auth-1-password');attr(password,{id:'lgPass',name:'password',autocomplete:'current-password',placeholder:'Tu contraseña',required:''});
attr(one('label[for="auth-1-password"]'),{for:'lgPass','data-login-copy':'password'}).textContent='Contraseña';
const forgot=one('label[for="lgPass"]').parentElement.querySelector('button');attr(forgot,{id:'login-forgot',onclick:'sbMailReset()','data-login-copy':'forgot'}).textContent='¿La has olvidado?';
const toggle=one('button[aria-label="Show password"]');attr(toggle,{id:'login-password-toggle','aria-label':'Mostrar contraseña','aria-controls':'lgPass','aria-pressed':'false'});
const submit=one('button[type="submit"]');submit.id='lg-mail';submit.innerHTML='<span data-login-copy="enter">Entrar</span>';
// Keep every invitation field and selector used by the existing security flow.
const confirm=email.closest('[data-slot="field"]').cloneNode(true);confirm.id='login-invite-confirm';confirm.hidden=true;
attr(confirm.querySelector('label'),{for:'lgPassConfirm'}).textContent='Repite tu contraseña';confirm.querySelector('label').removeAttribute('data-login-copy');
const confirmInput=confirm.querySelector('input');for(const name of [...confirmInput.attributes].map(a=>a.name))if(['required','inputmode','autocapitalize','spellcheck'].includes(name))confirmInput.removeAttribute(name);
attr(confirmInput,{id:'lgPassConfirm',name:'password-confirm',type:'password',autocomplete:'new-password',minlength:'8',placeholder:'Repite tu contraseña'});
one('[data-slot="field-group"]').append(confirm);
const note=document.createElement('div');attr(note,{id:'login-invite-note',class:'text-muted-foreground text-sm'});note.hidden=true;
note.innerHTML='<p>Te han invitado al equipo. Crea tu contraseña o entra con Google usando la cuenta invitada.</p><strong></strong>'+rendered.link;
note.querySelector('button').id='login-invite-existing';form.before(note);
// Preserve the existing provider handlers. Apple remains disabled by the app.
const socialButtons=[...surface.querySelectorAll('button')].filter(el=>/^(Google|Apple)$/.test(el.textContent.trim()));
if(socialButtons.length!==2)throw Error('Unexpected provider composition');
const social=socialButtons[0].parentElement;social.classList.add('studio-login-social');
for(const button of socialButtons){const provider=button.textContent.trim().toLowerCase();attr(button,{id:'lg-'+provider,onclick:`loginGo('${provider}')`});for(const child of [...button.childNodes])if(child.nodeType===3)child.remove();const span=document.createElement('span');span.dataset.loginCopy=provider;span.textContent='Continuar con '+(provider==='google'?'Google':'Apple');button.append(span);if(provider==='apple')button.style.display='none';}
const divider=social.previousElementSibling.querySelector('span');divider.dataset.loginCopy='or';divider.textContent='o continúa con';
const signup=social.nextElementSibling;signup.id='login-signup';const signupButton=signup.querySelector('button');attr(signupButton,{onclick:'sbMailSignup()','data-login-copy':'signup'}).textContent='Crear cuenta';for(const child of [...signup.childNodes])if(child.nodeType===3)child.remove();const signupText=document.createElement('span');signupText.dataset.loginCopy='newAccount';signupText.textContent='¿Todavía no tienes cuenta? ';signup.prepend(signupText,document.createTextNode(' '));
const scene=one('section:not([data-auth-surface])');scene.classList.add('studio-login-scene');scene.setAttribute('aria-label','Inspiración de interiorismo');
for(const img of scene.querySelectorAll('img')){img.src='/brand/login-interior.webp?v=365103';img.classList.add('studio-login-photo');attr(img,{width:'1086',height:'1448',decoding:'async'});}
const footer=document.createElement('footer');footer.className='studio-login-footer text-muted-foreground text-xs';footer.textContent='Moderno.app · Versión 2';surface.append(footer);
let index=await readFile(path.join(repo,'app/index.html'),'utf8');
const oldLogin=index.slice(index.indexOf('<div id="loginScreen"'),index.indexOf('<div class="overlay" id="overlay"'));
const oldDoc=parseHTML(oldLogin).document;const language=oldDoc.querySelector('.studio-login-language');
if(!language)throw Error('Missing existing language selector');
// Preserve the native language selector: it belongs to the existing app contract.
const markup='<!-- ReUI auth-1: generated by ui/login/build.mjs; auth handlers remain in index.html. -->\n<div id="loginScreen" class="studio-login" style="display:grid" lang="es">\n<div class="studio-login-controls">'+language.outerHTML+rendered.theme+'</div>\n'+document.body.innerHTML+rendered.status+'\n</div>\n';
index=index.replace(/<!-- ReUI auth-1: generated[^\n]*\n/,'').replace(oldLogin,markup);
await writeFile(path.join(repo,'app/index.html'),index);
run(process.execPath,['node_modules/@tailwindcss/cli/dist/index.mjs','-i','theme.css','-o','.compiled.css','--minify']);
const css=postcss.parse(await readFile(path.join(dir,'.compiled.css'),'utf8'));
// Flatten layers so the island outranks the legacy unlayered app stylesheet.
css.walkAtRules('layer',rule=>{if(rule.nodes)rule.replaceWith(...rule.nodes);else rule.remove();});
css.walkRules(rule=>{
 let parent=rule.parent;while(parent){if(parent.type==='atrule'&&/keyframes$/.test(parent.name))return;parent=parent.parent;}
 rule.selectors=rule.selectors.map(selector=>{
  if([':root',':host','html','body'].includes(selector))return 'html body #loginScreen';
  if(selector==='.dark')return 'html body #loginScreen.dark';
  return 'html body #loginScreen '+selector;
 });
});
const shell=await readFile(path.join(dir,'shell.css'),'utf8');
await writeFile(path.join(repo,'app/studio-login.css'),'/*! Moderno.app Login · ReUI auth-1, licensed end product. https://reui.io/legal/license */\n'+css.toString()+'\n'+shell);
const fontDir=path.join(repo,'app/brand/reui');await mkdir(fontDir,{recursive:true});
await copyFile(path.join(dir,'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'),path.join(fontDir,'geist-latin-wght-normal.woff2'));
await copyFile(path.join(dir,'node_modules/@fontsource-variable/geist/LICENSE'),path.join(fontDir,'LICENSE-Geist.txt'));
console.log('Login generated from installed auth-1; local assets and existing auth bindings.');
