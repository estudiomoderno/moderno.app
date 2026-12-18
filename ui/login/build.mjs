import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import postcss from 'postcss';
import { parseHTML } from 'linkedom';

const dir=fileURLToPath(new URL('.',import.meta.url)),repo=path.resolve(dir,'../..');
const run=(cmd,args)=>{const p=spawnSync(cmd,args,{cwd:dir,encoding:'utf8'});if(p.status!==0)throw Error(p.stderr||p.stdout);return p.stdout;};
const aliases = {'@/components':path.join(dir,'vendor/components'),'@/registry/base-nova/ui':path.join(dir,'vendor/components/ui'),'@/lib':path.join(dir,'vendor/lib')};
await build({entryPoints:[path.join(dir,'render.tsx')],outfile:path.join(dir,'.render.mjs'),bundle:true,platform:'node',format:'esm',packages:'external',jsx:'automatic',alias:aliases});
await build({
  entryPoints: [path.join(dir, 'grid.tsx')],
  outfile: path.join(repo, 'app/studio-login-grid.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  jsx: 'automatic',
  alias: aliases,
  define: {'process.env.NODE_ENV': '"production"'},
  legalComments: 'eof',
  banner: {js: '/*! Moderno.app Login · ReUI auth-1, licensed end product. https://reui.io/legal/license */'},
});
const rendered=JSON.parse(run(process.execPath,['.render.mjs']));
const {document}=parseHTML('<html><body>'+rendered.page+'</body></html>');
const one=selector=>{const el=document.querySelector(selector);if(!el)throw Error('Block contract changed: '+selector);return el;};
const attr=(el,values)=>{for(const [k,v] of Object.entries(values))el.setAttribute(k,v);return el;};
// Discard SSR resource hints; all finished-product assets are served locally.
document.querySelectorAll('link[rel="preload"]').forEach(el=>el.remove());
const layout=document.body.firstElementChild;layout.classList.add('studio-login-layout');
const gridHost = document.createElement('div');
attr(gridHost, {id: 'login-grid', class: 'contents', 'aria-hidden': 'true'});
const staticGrid = layout.firstElementChild;
staticGrid.before(gridHost);
gridHost.append(staticGrid);
const surface=one('[data-auth-surface]');attr(surface,{class:surface.className+' studio-login-panel','aria-label':'Inicio de sesión'});
// Extend the original split layout to tablets using the same columns and gap.
surface.parentElement.classList.add('md:grid-cols-[minmax(0,400px)_minmax(0,450px)]', 'md:gap-24');
const heading=one('h1');heading.textContent='Iniciar sesión';heading.dataset.loginCopy='title';
const subtitle=heading.nextElementSibling;subtitle.textContent='Te damos la bienvenida a Moderno.app.';subtitle.dataset.loginCopy='welcome';
const logo=heading.parentElement.previousElementSibling;
logo.outerHTML = '<div class="size-8 shrink-0"><img class="studio-login-symbol size-8 object-contain" src="/brand/moderno_app_simbolo_negro.svg?v=201" alt="Moderno.app" width="32" height="32"></div>';
const form=one('form');attr(form,{id:'lgAlt',onsubmit:'event.preventDefault();sbMailLogin()'});
const email=one('#auth-1-identifier');attr(email,{id:'lgEmail',name:'email',type:'email',autocomplete:'username',inputmode:'email',autocapitalize:'none',spellcheck:'false',placeholder:'tu@estudio.com',required:''});
attr(one('label[for="auth-1-identifier"]'),{for:'lgEmail','data-login-copy':'email'}).textContent='Correo electrónico';
email.closest('[data-slot="field"]').classList.add('studio-login-field');
const password=one('#auth-1-password');attr(password,{id:'lgPass',name:'password',autocomplete:'current-password',placeholder:'Tu contraseña',required:''});
attr(one('label[for="auth-1-password"]'),{for:'lgPass','data-login-copy':'password'}).textContent='Contraseña';
const forgot=one('label[for="lgPass"]').parentElement.querySelector('button');attr(forgot,{id:'login-forgot',onclick:'sbMailReset()','data-login-copy':'forgot'}).textContent='¿La has olvidado?';
const toggle=one('button[aria-label="Show password"]');attr(toggle,{id:'login-password-toggle','aria-label':'Mostrar contraseña','aria-controls':'lgPass','aria-pressed':'false'});
toggle.firstElementChild.setAttribute('data-login-password-icon', 'masked');
toggle.insertAdjacentHTML('beforeend', rendered.eyeOff);
attr(toggle.lastElementChild, {'data-login-password-icon': 'visible', hidden: ''});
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
// Keep the template's Google button and the existing OAuth handler.
const socialButtons=[...surface.querySelectorAll('button')].filter(el=>/^(Google|Apple)$/.test(el.textContent.trim()));
if(socialButtons.length!==2)throw Error('Unexpected provider composition');
const social=socialButtons[0].parentElement;social.classList.add('studio-login-social');
const [google, apple] = socialButtons;
apple.remove();
attr(google, {id: 'lg-google', onclick: "loginGo('google')"});
for (const child of [...google.childNodes]) if (child.nodeType === 3) child.remove();
google.append(document.createTextNode('Continuar con Google'));
social.classList.remove('sm:grid-cols-2');
const divider=social.previousElementSibling.querySelector('span');divider.dataset.loginCopy='or';divider.textContent='o continúa con';
const loginContent = social.parentElement;
const signupPrompt = social.nextElementSibling;
signupPrompt.id = 'login-signup';
signupPrompt.innerHTML = '¿Aún no tienes cuenta? ' + rendered.registerLink;
loginContent.id = 'login-step';

// Reuse auth-1 fields and variants inside the same layout, with separate form IDs.
const registration = loginContent.cloneNode(true);
registration.id = 'register-step';
registration.hidden = true;
registration.querySelector('h1').textContent = 'Crea tu cuenta gratis';
const registrationIntro = registration.querySelector('[data-login-copy="welcome"]');
registrationIntro.removeAttribute('data-login-copy');
registrationIntro.textContent = 'Crea tu cuenta para continuar con la configuración de tu estudio.';
registration.querySelector('#login-invite-note').remove();
registration.querySelector('#login-invite-confirm').remove();
registration.querySelector('#login-forgot').remove();
const registerForm = registration.querySelector('form');
registerForm.id = 'register-form';
registerForm.removeAttribute('onsubmit');
registerForm.setAttribute('method', 'post');
registerForm.querySelector('[data-slot="field-group"]').insertAdjacentHTML('afterbegin', rendered.nameField);
const registerEmail = registerForm.querySelector('#lgEmail');
attr(registerEmail, {id: 'register-email', autocomplete: 'email'});
registerForm.querySelector('label[for="lgEmail"]').htmlFor = 'register-email';
const registerPassword = registerForm.querySelector('#lgPass');
attr(registerPassword, {id: 'register-password', autocomplete: 'new-password', minlength: '8', placeholder: 'Crea tu contraseña'});
registerForm.querySelector('label[for="lgPass"]').htmlFor = 'register-password';
attr(registerForm.querySelector('#login-password-toggle'), {id: 'register-password-toggle', 'aria-controls': 'register-password'});
const registerSubmit = registerForm.querySelector('#lg-mail');
registerSubmit.id = 'register-submit';
registerSubmit.textContent = 'Crear cuenta gratis';
const registerGoogle = registration.querySelector('#lg-google');
registerGoogle.parentElement.classList.remove('studio-login-social');
registerGoogle.id = 'register-google';
registerGoogle.removeAttribute('onclick');
// The template's Google artwork has internal SVG IDs. Namespace the second copy.
const googleSvg = registerGoogle.querySelector('svg');
if (googleSvg) {
  const ids = new Map([...googleSvg.querySelectorAll('[id]')].map(el => [el.id, `register-google-${el.id}`]));
  for (const el of [googleSvg, ...googleSvg.querySelectorAll('*')]) {
    for (const {name, value} of [...el.attributes]) {
      let next = value;
      if (name === 'id') {
        next = ids.get(value) ?? value;
      } else if ((name === 'href' || name === 'xlink:href') && value.startsWith('#')) {
        const target = ids.get(value.slice(1));
        if (target) next = `#${target}`;
      } else {
        next = value.replace(/url\(#([^)]+)\)/g, (reference, id) => ids.has(id) ? `url(#${ids.get(id)})` : reference);
      }
      if (next !== value) el.setAttribute(name, next);
    }
  }
}
const back = registration.querySelector('#login-signup');
back.removeAttribute('id');
back.innerHTML = '¿Ya tienes cuenta? ' + rendered.loginLink;
const registerStatus = document.createElement('p');
attr(registerStatus, {id: 'register-status', class: 'text-muted-foreground text-sm', role: 'status'});
registerStatus.hidden = true;
registerForm.append(registerStatus);
loginContent.after(registration);

const verification = document.createElement('div');
attr(verification, {id: 'register-verify-step', class: loginContent.className});
verification.hidden = true;
const verifyLogo = loginContent.querySelector('.studio-login-symbol').parentElement.cloneNode(true);
verifyLogo.classList.add('mx-auto');
const verificationHost = document.createElement('div');
verificationHost.id = 'register-verify-content';
verification.append(verifyLogo, verificationHost);
registration.after(verification);
const scene=one('section:not([data-auth-surface])');scene.classList.add('studio-login-scene');scene.setAttribute('aria-label','Inspiración de interiorismo');
scene.classList.add('md:flex', 'md:justify-end');
const [lightCover, darkCover] = scene.querySelectorAll('img');
darkCover.remove();
lightCover.src = '/brand/login-cover.webp';
lightCover.classList.remove('dark:hidden');
lightCover.classList.add('studio-login-photo');
attr(lightCover, {width: '640', height: '1251', decoding: 'async'});
let index=await readFile(path.join(repo,'app/index.html'),'utf8');
const oldLogin=index.slice(index.indexOf('<div id="loginScreen"'),index.indexOf('<div class="overlay" id="overlay"'));
if (!oldLogin) throw Error('Missing current login markup');
const markup='<!-- ReUI auth-1: generated by ui/login/build.mjs; auth handlers remain in index.html. -->\n<div id="loginScreen" class="studio-login" style="display:grid" lang="es">\n<div id="registration-progress" hidden></div>\n'+document.body.innerHTML+rendered.status+'\n</div>\n';
index=index.replace(/<!-- ReUI auth-1: generated[^\n]*\n/,'').replace(oldLogin,markup);
await writeFile(path.join(repo,'app/index.html'),index);
run(process.execPath,['node_modules/@tailwindcss/cli/dist/index.mjs','-i','theme.css','-o','.compiled.css','--minify']);
const css=postcss.parse(await readFile(path.join(dir,'.compiled.css'),'utf8'));
css.append(postcss.parse(await readFile(path.join(dir,'reui-palette.css'),'utf8')));
// Flatten layers so the island outranks the legacy unlayered app stylesheet.
css.walkAtRules('layer',rule=>{if(rule.nodes)rule.replaceWith(...rule.nodes);else rule.remove();});
css.walkRules(rule=>{
 let parent=rule.parent;while(parent){if(parent.type==='atrule'&&/keyframes$/.test(parent.name))return;parent=parent.parent;}
 rule.selectors=rule.selectors.map(selector=>{
  if([':root',':host','html','body'].includes(selector))return 'html body #loginScreen';
  return 'html body #loginScreen '+selector;
 });
});
const shell=await readFile(path.join(dir,'shell.css'),'utf8');
await writeFile(path.join(repo,'app/studio-login.css'),'/*! Moderno.app Login · ReUI auth-1, licensed end product. https://reui.io/legal/license */\n'+css.toString()+'\n'+shell);
const fontDir=path.join(repo,'app/brand/reui');await mkdir(fontDir,{recursive:true});
await copyFile(path.join(dir,'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'),path.join(fontDir,'geist-latin-wght-normal.woff2'));
await copyFile(path.join(dir,'node_modules/@fontsource-variable/geist/LICENSE'),path.join(fontDir,'LICENSE-Geist.txt'));
console.log('Login generated from installed auth-1; local assets and existing auth bindings.');
