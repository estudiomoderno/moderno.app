import test from 'node:test';
import assert from 'node:assert/strict';
import finance from '../app/project-finance.js';
import sync from '../app/sync-merge.js';

const invoiceRow = {
  id: '1', channel: 'in', reference: 'FV-1', amount: 1210, base: 1000, postedAt: '2026-01-02',
  received: 300, outstanding: 910, receipts: [{ date: '2026-03-01', amount: 300 }],
};
const cost = { id: '2', channel: 'out', amount: 242, base: 200, postedAt: '2026-03-03', status: 'Pagado' };
const records = {
  budget: 3000, forecast: 1790, invoices: [{ ref: 'FV-1', date: '2026-01-02', amount: 1210 }],
  entries: [invoiceRow, cost],
};

test('project finance keeps invoice and ledger totals separate and excludes duplicate ledger IDs', () => {
  const result = finance.calculate({ ...records, entries: [invoiceRow, invoiceRow, cost] });
  assert.equal(result.invoiced, 1210);
  assert.equal(result.income, 1210);
  assert.equal(result.expenses, 242);
  assert.equal(result.received, 300);
  assert.equal(result.due, 910);
  assert.equal(result.paid, 242);
  assert.equal(result.benefit, 800);
  assert.equal(result.margin, 80);
  assert.deepEqual(result.points.map(row => row.month), ['2026-01', '2026-02', '2026-03']);
});

test('cash uses collection dates and margins require comparable recorded bases', () => {
  const period = finance.calculate(records, '2026-03-01', '2026-03-31');
  assert.equal(period.invoiced, 0);
  assert.equal(period.received, 300);
  assert.equal(period.benefit, null);
  const partial = finance.calculate({ ...records, entries: [invoiceRow, { ...cost, base: null }] });
  assert.equal(partial.benefit, null);
  assert.equal(partial.margin, null);
  const unlinked = finance.calculate({ ...records, invoices: [...records.invoices, { ref: 'FV-2', amount: 200 }] });
  assert.equal(unlinked.margin, null);
});

test('finance CSV escapes configurable text without converting it into formulas', () => {
  assert.match(finance.csv([{ ...invoiceRow, title: '=SUM(A1)', counterparty: 'Nombre "con comillas"' }]),
    /"'=SUM\(A1\)";"Nombre ""con comillas"""/);
});

test('concurrent appends preserve the first messages in the same project and isolate other projects', () => {
  const message = (tail, authorId) => ({ id: '00000000-0000-4000-8000-00000000000' + tail, authorId, txt: 'Hola' });
  const a = message('1', 'persona-a'), b = message('2', 'persona-b');
  const base = [{ id: 1 }, { id: 2 }];
  const local = [{ id: 1, internalChat: [a] }, { id: 2 }];
  const remote = [{ id: 1, internalChat: [b] }, { id: 2 }];
  assert.deepEqual(sync.mergeSavedData(base, local, remote), [{ id: 1, internalChat: [b, a] }, { id: 2 }]);
});


const editor = { id: 'editor-fixture', name: 'Persona ficticia' };
const clock = '2026-03-02T10:00:00.000Z';
const movement = (end, amount) => ({
  type: 'add', id: '00000000-0000-4000-8000-00000000000' + end,
  amount, date: '2026-03-02', method: 'Transferencia', note: 'Movimiento ficticio',
});

test('partial payments and collections share balance and retain original amounts and receipts', () => {
  const expense = { id: 2, kind: 'out', amount: 121, base: 100, irpf: 15, status: 'pend' };
  const first = finance.movementChange(expense, { ...movement('1', '48.55'), file: { name: 'Justificante ficticio.pdf' } }, editor, clock);
  assert.equal(first.status, 'pend');
  assert.deepEqual(finance.balance(first), { total: 106, recorded: 48.55, settled: 48.55, pending: 57.45, historical: false });
  assert.equal(finance.movementChange(first, movement('1', '48.55'), editor, clock), first);
  assert.throws(() => finance.movementChange(first, movement('2', '57.46'), editor, clock), /supera/);
  assert.throws(() => finance.movementChange(first, movement('2', '1.001'), editor, clock), /decimales/);
  assert.equal(finance.history(expense).length, 0);
  const full = finance.movementChange(first, movement('2', '57.45'), editor, clock);
  assert.equal(full.status, 'cobr');
  assert.equal(full.pagos[0].file.name, 'Justificante ficticio.pdf');
  assert.equal(full.pagos[1].author.id, editor.id);
  assert.equal(finance.balance(full).pending, 0);
  const corrected = finance.movementChange(full, { type: 'annul', index: 1, reason: 'Duplicado ficticio' }, editor, clock);
  assert.equal(corrected.status, 'pend');
  assert.equal(finance.balance(corrected).pending, 57.45);
  assert.equal(corrected.pagos[1].annulmentReason, 'Duplicado ficticio');
  assert.equal(corrected.pagos[1].annulledBy.id, editor.id);
  const historical = { ...expense, status: 'cobr' };
  assert.equal(finance.balance(historical).historical, true);
  assert.throws(() => finance.movementChange(historical, movement('2', '10'), editor, clock), /saldo pendiente/);
  const sale = finance.movementChange({ kind: 'in', amount: 100, status: 'env' }, movement('4', '40'), editor, clock);
  assert.equal(finance.balance(sale).pending, 60);
  assert.equal(sale.cobros.length, 1);
});

test('concurrent settlements or balance changes of one record cannot be added across versions', () => {
  const income = { id: 1, kind: 'in', amount: 100, status: 'pend', cobros: [] };
  const local = finance.movementChange(income, movement('1', '70'), editor, clock);
  const remote = finance.movementChange(income, movement('2', '70'), editor, clock);
  assert.throws(() => sync.mergeSavedData({entries: [income]}, {entries: [local]}, {entries: [remote]}), /movimientos o el saldo/);
  assert.throws(() => sync.mergeSavedData({entries: [income]}, {entries: [local]}, {entries: [{...income, amount: 65}]}), /movimientos o el saldo/);
  assert.deepEqual(sync.mergeSavedData({entries: [income]}, {entries: [local]}, {entries: [local]}), {entries: [local]});
  assert.deepEqual(sync.mergeSavedData({entries: [income]}, {entries: [local]}, {entries: [{...income, concept: 'Concepto ficticio'}]}),
    {entries: [{...local, concept: 'Concepto ficticio'}]});
});

test('reparto exacto conserva hitos facturados y ajusta el día al último válido del mes', () => {
  const locked = { id: 'old', concept: 'Anticipo ficticio', amount: 499, due: '2026-01-02', invRef: 'FV-FIC' };
  const links = item => Boolean(item.invRef);
  let id = 0;
  const identify = () => ++id;
  const result = finance.changePlan([locked], 1200, {type: 'distribute', amount: '1200', count: '4', date: '2026-01-31', split: true}, links, identify);
  assert.equal(result.rows[0], locked);
  assert.deepEqual(result.rows.slice(1).map(row => [row.amount,row.due]), [[233.66,'2026-01-31'],[233.66,'2026-02-28'],[233.68,'2026-03-31']]);
  assert.throws(() => finance.changePlan([locked], 1200, {type: 'edit', id: 'old', concept: 'Cambio', amount: '120'}, links, identify), /vinculado/);
  assert.throws(() => finance.changePlan([locked], 1200, {type: 'distribute', amount: '200', count: '2', date: '2026-01-31', split: true}, links, identify), /facturados/);
  assert.deepEqual(finance.changePlan([locked], 1200, {type: 'remove', id: 'old'}, links, identify), {budget: 1200, rows: []});
  assert.equal(locked.invRef, 'FV-FIC');
});

test('changing expense status covers only the unpaid amount and reverses without losing payment history', () => {
  const expense = { id: 2, kind: 'out', amount: 121, base: 100, irpf: 15, status: 'pend' };
  const change = (row, status) => finance.expenseStatusChange(row, status, editor, clock, '2026-03-02');
  const first = finance.movementChange(expense, { ...movement('1', '48.55'), file: { name: 'Recibo.pdf' } }, editor, clock);
  const paid = change(first, 'cobr');
  assert.equal(paid.pagos[1].amount, 57.45);
  assert.equal(paid.pagos[1].source, 'expense-status');
  assert.equal(finance.balance(paid).pending, 0);
  assert.equal(change(paid, 'cobr'), paid);
  const pending = change(paid, 'pend');
  assert.equal(finance.balance(pending).pending, 106);
  assert.equal(pending.pagos[0].file.name, 'Recibo.pdf');
  assert.ok(pending.pagos.every(p => p.annulledAt && p.annulledBy.id === editor.id));
  assert.equal(change(pending, 'pend'), pending);
  assert.equal(change(pending, 'cobr').pagos[2].amount, 106);
  assert.deepEqual(change({ ...expense, status: 'cobr' }, 'pend'), expense);
  assert.throws(() => change({ ...expense, kind: 'in' }, 'cobr'), /inválido/);
  assert.throws(() => change(expense, 'parc'), /inválido/);
});
