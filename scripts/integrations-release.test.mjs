import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../app/integrations-ui.js', import.meta.url), 'utf8');

function fixture(backend) {
  const calls = [];
  const host = {isConnected: true, shadowRoot: null, innerHTML: ''};
  let props;
  const context = {
    SUPABASE_URL: backend, ESTUDIO_ID: 'estudio-ficticio', _accessLoading: false, _accessRole: 'admin',
    state: {sessionUser: {id: 'persona-ficticia'}, view: 'ajustes'},
    canView: () => true,
    sb: {rpc: async (name, args) => { calls.push([name, args]); return {data: []}; }},
    document: {getElementById: () => host, addEventListener() {}},
    go: view => { calls.push(['go', view]); context.state.view = view; },
    calIcsAll: () => calls.push(['exportar .ics']),
    queueMicrotask,
    window: {
      ModernoGoogleDrive: { enabled: () => false, status() {}, resetIfChanged() {}, prepare() {} },
      ModernoMail: {open: (provider, surface) => calls.push(['Mail', provider, surface])},
      ModernoCalendarSubscriptions: {
        create: () => {
          calls.push(['crear cliente de suscripción']);
          return {status: async () => ({issued: false})};
        },
      },
      ModernoProfileComponent: {mountIntegrations: () => ({update: value => { props = value; }, unmount() {}})},
    },
  };
  vm.runInNewContext(source, context);
  return {calls, context, props: () => props};
}

const settle = () => new Promise(resolve => setImmediate(resolve));

test('la web reutiliza el alta de Mail y mantiene la suscripción nueva en Prueba', async () => {
  const {calls, context, props} = fixture('https://auth.moderno.app');
  context.window.IntegrationsUI.mount();
  await settle();
  assert.deepEqual(calls.map(call => call[0]), ['mail_connection_status']);
  assert.equal(props().production, true);
  assert.equal(props().appleAvailable, false);
  await assert.rejects(props().onAction('appleOpen'), /no está disponible/);
  await props().onAction('calendarExport');
  await props().onAction('gmailConnect');
  assert.deepEqual(calls.slice(1), [['exportar .ics'], ['go', 'mail'], ['Mail', 'gmail', 'mail']]);
});

test('Moderno Prueba usa su cliente de calendario y mantiene el alta de Mail aislada', async () => {
  const {calls, context, props} = fixture('https://chsilowzrtumbcofspwv.supabase.co');
  context.window.IntegrationsUI.mount();
  await settle();
  assert.equal(props().appleAvailable, true);
  assert.equal(props().canOpen.mail, false);
  await assert.rejects(props().onAction('gmailConnect'), /no está disponible/);
  assert.deepEqual(calls.map(call => call[0]), ['mail_connection_status', 'crear cliente de suscripción']);
});
