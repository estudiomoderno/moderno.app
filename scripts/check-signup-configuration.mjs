import { readFile } from 'node:fs/promises';

// Check the public Auth settings used by the app without creating users or sending email.
const html = await readFile(new URL('../app/index.html', import.meta.url), 'utf8');
const origin = /const SUPABASE_URL\s*=\s*"([^"]+)"/.exec(html)?.[1];
const key = /const SUPABASE_ANON_KEY\s*=\s*"([^"]+)"/.exec(html)?.[1];
if (origin !== 'https://auth.moderno.app' || !key?.startsWith('sb_publishable_')) {
  throw Error('Configuración pública de Auth no reconocida.');
}

const response = await fetch(`${origin}/auth/v1/settings`, {
  headers: {apikey: key},
  redirect: 'error',
  credentials: 'omit',
  signal: AbortSignal.timeout(15_000),
});
if (!response.ok) throw Error(`La configuración pública de Auth respondió HTTP ${response.status}.`);
const settings = await response.json();
if (settings.disable_signup !== false || settings.external?.email !== true || settings.external?.google !== true) {
  throw Error('El proyecto debe admitir registro por correo y con Google.');
}
if (settings.mailer_autoconfirm !== false) {
  throw Error('El registro por correo debe exigir confirmación antes de iniciar sesión.');
}
console.log('Auth de producción permite el registro por correo y Google y exige confirmar el correo.');
