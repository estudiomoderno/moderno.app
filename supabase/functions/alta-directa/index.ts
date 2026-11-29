import { createPasswordRegistration } from './core.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const appOrigin = Deno.env.get('MODERNO_DIRECT_APP_ORIGIN') ?? 'https://app.moderno.app';
const publicKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
if (!url || !publicKey || !serviceKey) throw Error('Configuración de Auth incompleta.');
Deno.serve(createPasswordRegistration({ url, appOrigin, publicKey, serviceKey }));
