/* Dashboard projection of the existing project and accounting records. */
var ModernoProjectFinance = (() => {
  const clean = rows => [...new Map(rows.map((row, index) => [String(row.id ?? row.ref ?? 'row:' + index), row])).values()];
  const amount = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const sum = (rows, get = row => row.amount) => Math.round(rows.reduce((total, row) => total + (amount(get(row)) ?? 0), 0) * 100) / 100;
  const rangeMatches = (date, from, to) => (!from && !to) || Boolean(date && (!from || date >= from) && (!to || date <= to));
  function calculate({ entries, invoices, budget, forecast }, from = '', to = '') {
    const all = clean(entries).filter(row => amount(row.amount) !== null);
    const moves = all.filter(row => rangeMatches(row.postedAt, from, to));
    const income = moves.filter(row => row.channel === 'in');
    const expenses = moves.filter(row => row.channel === 'out');
    const billed = clean(invoices).filter(row => rangeMatches(row.date, from, to));
    const receiptAmounts = all.filter(row => row.channel === 'in').flatMap(row => {
      if (!from && !to) return [row.received];
      return row.receipts.filter(receipt => rangeMatches(receipt.date, from, to)).map(receipt => receipt.amount);
    });
    const comparable = income.length > 0 && expenses.length > 0 &&
      [...income, ...expenses].every(row => amount(row.base) !== null) && sum(income, row => row.base) > 0 &&
      billed.every(invoice => income.some(row => row.reference === invoice.ref)) &&
      income.every(row => !row.pendingRecognition);
    const benefit = comparable ? Math.round((sum(income, row => row.base) - sum(expenses, row => row.base)) * 100) / 100 : null;
    const series = new Map();
    for (const move of moves) {
      if (!move.postedAt) continue;
      const month = move.postedAt.slice(0, 7);
      const point = series.get(month) || { month, receipts: 0, held: 0 };
      point[move.channel === 'in' ? 'receipts' : 'held'] += move.amount;
      series.set(month, point);
    }
    const months = [...series.keys()].sort(), points = [];
    if (months.length) {
      // For a sparse multi-year ledger, include missing calendar months.
      const last = months.at(-1), first = new Date(months[0] + '-01T00:00:00Z');
      for (let month = first; month.toISOString().slice(0, 7) <= last; month.setUTCMonth(month.getUTCMonth() + 1)) {
        const key = month.toISOString().slice(0, 7);
        points.push(series.get(key) || { month: key, receipts: 0, held: 0 });
      }
    }
    return {
      moves, points, budget, forecast, income: sum(income), expenses: sum(expenses),
      invoiced: sum(billed), received: sum(receiptAmounts, value => value), due: sum(income, row => row.outstanding),
      receivedForEntries: sum(income, row => row.received),
      paid: sum(expenses.filter(row => row.status === 'Pagado')), payables: sum(expenses.filter(row => row.status === 'Pendiente')),
      benefit, margin: benefit === null ? null : 100 * benefit / sum(income, row => row.base),
    };
  }
  function csv(rows) {
    const cell = value => {
      const raw = String(value ?? '');
      // CSV opened in a spreadsheet must not evaluate user-entered concepts or names.
      return '"' + (/^[\s]*[=+@-]/.test(raw) && typeof value !== 'number' ? "'" : '') + raw.replace(/"/g, '""') + '"';
    };
    return '\uFEFF' + [
      ['Fecha', 'Referencia', 'Concepto', 'Contraparte', 'Tipo', 'Estado', 'Importe'],
      ...rows.map(row => [row.postedAt, row.reference, row.title, row.counterparty, row.channel === 'in' ? 'Ingreso' : 'Gasto', row.status, row.amount]),
    ].map(row => row.map(cell).join(';')).join('\r\n');
  }
  return { calculate, csv };
})();
if (typeof module !== 'undefined') module.exports = ModernoProjectFinance;
