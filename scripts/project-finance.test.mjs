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

