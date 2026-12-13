import { readdirSync, readFileSync } from 'node:fs';

const directory = new URL('../supabase/migrations/', import.meta.url);
const filename = readdirSync(directory).find(name => name.endsWith('_avisos_recibos_por_usuario.sql'));
if (!filename) throw Error('Falta la migración de recibos de avisos');
const migration = readFileSync(new URL(filename, directory), 'utf8')
  .replace(/^begin;\s*$/mi, '').replace(/^commit;\s*$/mi, '');
const fixture = readFileSync(new URL('./sql/notification-receipts-checks.sql', import.meta.url), 'utf8');
process.stdout.write(fixture.replace('-- INSTALL_RECEIPTS_MIGRATION', () => migration));
