import assert from 'node:assert/strict';
import test from 'node:test';
import notices from '../app/notification-center.js';
import work from '../app/project-work.js';

const now = Date.parse('2026-12-09T10:00:00Z');
const settings = {
  now, today: '2026-12-09', member: { id: 'm1', name: 'Profesional ficticia' }, canProjects: true, canFinance: true, canCalendar: true, canChat: true,
  canBrand: row => !row.brand || row.brand === 'allowed', canLegacy: (row, projects) => row.view !== 'proyecto' || projects.has(String(row.arg)),
  pending: entry => entry.balance, format: amount => `${amount} €`, work: (project, day) => work.rows(project.obraF, day),
};
function fixture() {
  return {
    projects: [{ id: '9', brand: 'allowed', num: 'PR-F1', name: 'Estudio ficticio', tasks: [{ id: '30', type: 'Incidencia', title: 'Incidencia de prueba', due: '2026-12-06' },
      { id: '31', title: 'Tarea de prueba', due: '2026-12-20' }], obraF: [{ id: 'c0', name: 'Retraso de capítulo', end: '2026-12-01', items: [{ t: 'Un trabajo', done: false }] }],
      internalChat: [{ id: 'f1', authorId: 'm2', ts: now - 60, txt: 'Mensaje compañero' }, { id: 'f2', authorId: 'm1', ts: now - 60, txt: 'Mi mensaje' }] },
    { id: '10', brand: 'other', tasks: [{ id: '42', title: 'NO APARECE' }] }],
    entries: [{ id: '1', kind: 'in', balance: 42, due: '08/12/2026', link: 'FICTICIA', pid: '9' },
      { id: '2', kind: 'in', balance: 9, due: '2026-12-20', link: 'F2' },
      { id: '3', kind: 'out', balance: 10, due: '8/12/2026', concept: 'Pago ficticio' },
      { id: '4', kind: 'out', balance: 10, date: '01/01/2021', concept: 'NO INFERIR VENCIMIENTO' },
      { id: '5', kind: 'in', balance: 3, pid: '10', link: 'NO APARECE' }],
    cal: { events: [{ title: 'Visita ficticia', date: '2026-12-09' }, { title: 'Ayer', date: '2026-12-08' }] },
    notifs: [{ id: 'l1', txt: 'Un comentario anterior', when: 'Ayer', read: true, view: 'proyecto', arg: '9' }],
  };
}

test('centraliza las ocho fuentes autorizadas y no inventa vencimientos de gastos', () => {
  const state = fixture();
  const saved = structuredClone(state);
  const { entries } = notices.reconcile(notices.collect(state, settings), {}, now);
  assert.deepEqual(entries.map(row => row.category).sort(), [
    'Actividad', 'Cobro pendiente', 'Conversación del equipo', 'Factura vencida', 'Incidencia vencida', 'Pago vencido', 'Recordatorio', 'Retraso de obra', 'Tarea pendiente',
  ].sort());
  assert.equal(entries.filter(row => row.type === 'task' && row.id === '30').length, 1);
  assert.equal(entries.some(row => row.title.includes('NO')), false);
  assert.deepEqual(state, saved);
});

test('mantiene historial al resolverse, deduplica recargas y vuelve a avisar al vencer o reabrirse', () => {
  const state = fixture();
  const first = notices.reconcile(notices.collect(state, settings), {}, now);
  const task = first.entries.find(row => row.type === 'task' && row.id === '30');
  const chat = first.entries.find(row => row.category === 'Conversación del equipo');
  first.ledger[task.key].read = true;
  first.ledger[chat.key].read = true;
  const replay = notices.reconcile(notices.collect(state, settings), first.ledger, now + 1000);
  assert.equal(replay.entries.length, first.entries.length);
  assert.equal(replay.entries.find(row => row.key === chat.key).read, true);
  assert.equal(replay.ledger[task.key].time, first.ledger[task.key].time);
  state.projects[0].tasks[0].col = 'listo';
  state.entries[0].balance = 0;
  const settled = notices.reconcile(notices.collect(state, settings), replay.ledger, now + 2000);
  assert.equal(settled.entries.find(row => row.key === task.key).active, false);
  assert.equal(settled.entries.find(row => row.title === 'FICTICIA').read, true);
  state.projects[0].tasks[0].col = 'pend';
  const reopened = notices.reconcile(notices.collect(state, settings), settled.ledger, now + 4000);
  assert.equal(reopened.entries.find(row => row.key === task.key).read, false);
});

test('el historial local solo almacena metadatos y respeta permisos actuales', () => {
  const state = fixture();
  const first = notices.reconcile(notices.collect(state, settings), {}, now);
  const restricted = notices.reconcile(notices.collect(state, { ...settings, canFinance: false, canChat: false, canProjects: false }), first.ledger, now + 1000);
  assert.deepEqual(restricted.entries.map(row => row.category), ['Recordatorio']);
  assert.equal(JSON.stringify(restricted.ledger).includes('Incidencia de prueba'), false);
  assert.equal(JSON.stringify(restricted.ledger).includes('FICTICIA'), false);
});

test('la huella conserva la lectura entre sesiones y distingue un vencimiento nuevo', () => {
  const state = fixture();
  const rows = notices.collect(state, settings);
  const current = rows.find(row => row.id === '31');
  const otherDevice = notices.collect(state, { ...settings, now: now + 50000 }).find(row => row.id === '31');
  assert.equal(notices.receiptKey(otherDevice), notices.receiptKey(current));
  state.projects[0].tasks[1].due = '2026-12-24';
  const changed = notices.collect(state, settings).find(row => row.id === '31');
  assert.notEqual(notices.receiptKey(changed), notices.receiptKey(current));
  const covered = notices.reconcile(rows, {}, now);
  covered.ledger[current.key].read = true;
  assert.equal(notices.reconcile([changed], covered.ledger, now + 50).entries[0].read, false);
  state.entries.push({id:'outside',kind:'in',projectId:'10',balance:54});
  assert.equal(notices.collect(state, settings).some(row=>row.id === 'outside'), false);
});
