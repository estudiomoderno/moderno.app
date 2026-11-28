/* Login-only language preference. Never modifies studio data or auth configuration. */
(()=>{
 const copy={
  es:{language:'Idioma del acceso',panel:'Inicio de sesión',email:'Correo electrónico',password:'Contraseña',forgot:'¿La has olvidado?',passwordHint:'Tu contraseña',enter:'Entrar',newAccount:'¿Todavía no tienes cuenta?',signup:'Crear cuenta',or:'o continúa con',google:'Continuar con Google',apple:'Continuar con Apple'},
  en:{language:'Sign-in language',panel:'Sign in',email:'Email address',password:'Password',forgot:'Forgot password?',passwordHint:'Your password',enter:'Sign in',newAccount:'Don’t have an account?',signup:'Create account',or:'or continue with',google:'Continue with Google',apple:'Continue with Apple'},
  fr:{language:'Langue de connexion',panel:'Connexion',email:'Adresse e-mail',password:'Mot de passe',forgot:'Mot de passe oublié ?',passwordHint:'Votre mot de passe',enter:'Se connecter',newAccount:'Vous n’avez pas encore de compte ?',signup:'Créer un compte',or:'ou continuer avec',google:'Continuer avec Google',apple:'Continuer avec Apple'},
  it:{language:'Lingua di accesso',panel:'Accedi',email:'Indirizzo email',password:'Password',forgot:'Password dimenticata?',passwordHint:'La tua password',enter:'Accedi',newAccount:'Non hai ancora un account?',signup:'Crea account',or:'oppure continua con',google:'Continua con Google',apple:'Continua con Apple'},
  pt:{language:'Idioma de acesso',panel:'Iniciar sessão',email:'Endereço de email',password:'Palavra-passe',forgot:'Esqueceu-se da palavra-passe?',passwordHint:'A sua palavra-passe',enter:'Entrar',newAccount:'Ainda não tem conta?',signup:'Criar conta',or:'ou continuar com',google:'Continuar com Google',apple:'Continuar com Apple'}
 };
 const accepts={es:'Aceptar invitación',en:'Accept invitation',fr:'Accepter l’invitation',it:'Accetta invito',pt:'Aceitar convite'};for(const key of Object.keys(copy))copy[key].accept=accepts[key];
 const headings={es:['Iniciar sesión','Te damos la bienvenida a Moderno.app.'],en:['Sign in','Welcome to Moderno.app.'],fr:['Connexion','Bienvenue sur Moderno.app.'],it:['Accedi','Ti diamo il benvenuto su Moderno.app.'],pt:['Iniciar sessão','Bem-vindo à Moderno.app.']};
 for(const key of Object.keys(copy)){copy[key].title=headings[key][0];copy[key].welcome=headings[key][1];}
 function boot(){
  const root=document.getElementById('loginScreen'),select=document.getElementById('login-language');if(!root||!select)return;
  const enterButton=document.getElementById('lg-mail'),arrow=enterButton.querySelector('svg')?.cloneNode(true);
  const key=(typeof LS_KEY==='string'?LS_KEY:'moderno')+':login-language';let language='es';
  try{const saved=localStorage.getItem(key);if(Object.hasOwn(copy,saved))language=saved;}catch(e){}
  const themeButton=document.getElementById('login-theme'),systemTheme=matchMedia('(prefers-color-scheme: dark)'),themeKey=key.replace('language','theme');let theme='auto';
  try{const saved=localStorage.getItem(themeKey);if(saved==='light'||saved==='dark')theme=saved;}catch(e){}
  function paintTheme(){
   const dark=theme==='dark'||theme==='auto'&&(document.body.classList.contains('dark')||systemTheme.matches);
   root.classList.toggle('dark',dark);
   if(themeButton){themeButton.setAttribute('aria-label',dark?'Usar modo claro':'Usar modo oscuro');themeButton.title=themeButton.getAttribute('aria-label');themeButton.querySelectorAll('[data-theme-icon]').forEach(icon=>icon.toggleAttribute('hidden',icon.dataset.themeIcon!==(dark?'light':'dark')));}
  }
  themeButton?.addEventListener('click',()=>{theme=root.classList.contains('dark')?'light':'dark';try{localStorage.setItem(themeKey,theme);}catch(e){}paintTheme();});
  systemTheme.addEventListener('change',paintTheme);new MutationObserver(paintTheme).observe(document.body,{attributes:true,attributeFilter:['class']});paintTheme();
  const toggle=document.getElementById('login-password-toggle');
  toggle?.addEventListener('click',()=>{const input=document.getElementById('lgPass'),visible=input.type==='password';input.type=visible?'text':'password';toggle.setAttribute('aria-pressed',String(visible));toggle.setAttribute('aria-label',visible?'Ocultar contraseña':'Mostrar contraseña');});
  const feedback=document.getElementById('login-feedback'),toast=document.getElementById('toast');
  if(feedback&&toast)new MutationObserver(()=>{if(root.style.display!=='none'&&feedback.textContent!==toast.textContent)feedback.textContent=toast.textContent;}).observe(toast,{childList:true,characterData:true,subtree:true});
  new MutationObserver(()=>document.getElementById('lgAlt').setAttribute('aria-busy',String(enterButton.disabled))).observe(enterButton,{attributes:true,attributeFilter:['disabled']});
  function paint(){
   const c=copy[language];root.lang=language;select.value=language;select.setAttribute('aria-label',c.language);select.title=c.language;
   root.querySelector('.studio-login-panel').setAttribute('aria-label',c.panel);
   root.querySelectorAll('[data-login-copy]').forEach(el=>{const text=c[el.dataset.loginCopy];if(text&&el.textContent!==text)el.textContent=text;});
   const pass=document.getElementById('lgPass');if(pass.placeholder!==c.passwordHint)pass.placeholder=c.passwordHint;
   // Existing password handler replaces its button text after a failed attempt.
   if(!enterButton.disabled&&!enterButton.querySelector('[data-login-copy]')){const label=document.createElement('span');label.dataset.loginCopy='enter';label.textContent=c.enter;enterButton.replaceChildren(label);if(arrow)enterButton.append(arrow.cloneNode(true));}
  }
  document.addEventListener('moderno:login-mode',paint);
  select.addEventListener('change',()=>{if(!Object.hasOwn(copy,select.value))return;language=select.value;try{localStorage.setItem(key,language);}catch(e){}paint();});
  new MutationObserver(paint).observe(document.getElementById('lg-mail'),{childList:true});paint();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
