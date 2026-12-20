/* Dashboard projection of the existing project and accounting records. */
var ModernoProjectFinance = (() => {
  const clean = rows => [...new Map(rows.map((row, index) => [String(row.id ?? row.ref ?? 'row:' + index), row])).values()];
  const amount = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const sum = (rows, get = row => row.amount) => Math.round(rows.reduce((total, row) => total + (amount(get(row)) ?? 0), 0) * 100) / 100;
  const rangeMatches = (date, from, to) => (!from && !to) || Boolean(date && (!from || date >= from) && (!to || date <= to));
  const cents = value => Math.round((amount(value) ?? 0) * 100);
  const unit = value => value / 100;
  const movementKey = row => row.kind === 'in' ? 'cobros' : 'pagos';
  const history = row => Array.isArray(row[movementKey(row)]) ? row[movementKey(row)] : [];
  const methods = ['Transferencia', 'Tarjeta', 'Efectivo', 'Bizum', 'Cheque', 'Otro'];
  function dateValid(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  function balance(row, total) {
    const withholding = (amount(row.base) ?? 0) * (amount(row.irpf) ?? 0) / 100;
    if (total == null) total = (amount(row.amount) ?? 0) - (row.kind === 'out' ? unit(cents(withholding)) : withholding);
    const due = cents(total);
    const recorded = history(row).filter(item => item && !item.annulledAt).reduce((sum, item) => sum + cents(item.amount), 0);
    const settled = row.status === 'cobr';
    return { total: unit(due), recorded: unit(recorded), settled: unit(settled ? due : recorded),
      pending: unit(settled ? 0 : Math.max(0, due - recorded)), historical: settled && recorded !== due };
  }
  function movementChange(row, change, author, timestamp, total) {
    const key = movementKey(row), list = history(row), status = balance(row, total);
    if (change.type === 'add') {
      if (list.some(item => item?.id === change.id)) return row;
      if (!/^[\da-f-]{36}$/i.test(change.id || '')) throw Error('Identificador de movimiento inválido.');
      const value = Number(change.amount), minor = cents(value);
      if (!Number.isSafeInteger(minor) || minor <= 0 || Math.abs(minor / 100 - value) > 0.000001) throw Error('Indica un importe válido con hasta dos decimales.');
      if (minor > cents(status.pending)) throw Error('El importe supera el saldo pendiente.');
      if (!dateValid(change.date)) throw Error('Indica una fecha válida.');
      if (!methods.includes(change.method)) throw Error('Selecciona una forma de pago.');
      const note = String(change.note || '').trim().slice(0, 3000);
      return { ...row, [key]: [...list, { id: change.id, amount: unit(minor), date: change.date, method: change.method,
        note, ...(change.file ? { file: change.file } : {}), createdAt: timestamp, author }],
        status: minor === cents(status.pending) ? 'cobr' : row.status };
    }
    if (change.type !== 'annul') throw Error('Operación no disponible.');
    const index = change.index;
    const recorded = list[index];
    if (recorded?.annulledAt) return row;
    if (!recorded || typeof index !== 'number' || status.historical) throw Error('El movimiento no está disponible para anulación.');
    const reason = String(change.reason || '').trim().slice(0, 3000);
    if (!reason) throw Error('Indica el motivo de la anulación.');
    const updated = [...list];
    updated[index] = { ...recorded, annulledAt: timestamp, annulledBy: author, annulmentReason: reason };
    return { ...row, [key]: updated, status: row.status === 'cobr' ? (row.kind === 'out' ? 'pend' : 'env') : row.status };
  }

  function expenseStatusChange(row, status, author, timestamp, date) {
    if (row.kind !== 'out' || !['cobr', 'pend'].includes(status)) throw Error('Estado de gasto inválido.');
    const money = balance(row);
    if (status === 'cobr') {
      if (row.status === status) return row;
      if (!money.pending) return { ...row, status };
      const paid = movementChange(row, { type: 'add', id: crypto.randomUUID(), amount: money.pending,
        date, method: 'Otro', note: 'Marcada como pagada desde Gastos' }, author, timestamp);
      paid.pagos.at(-1).source = 'expense-status';
      return paid;
    }
    // Historical paid expenses may have no breakdown. Keep all receipts and
    // reversal metadata, including when a partial payment was entered manually.
    let updated = row.status === status ? row : { ...row, status };
    history(row).forEach((payment, index) => {
      if (payment && !payment.annulledAt) updated = movementChange(updated,
        { type: 'annul', index, reason: 'Cambio a Pendiente desde Gastos' }, author, timestamp);
    });
    return updated;
  }

  function shiftMonth(value, month) {
    const [year, baseMonth, day] = value.split('-').map(Number);
    const target = new Date(Date.UTC(year, baseMonth - 1 + month, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(day, lastDay));
    return target.toISOString().slice(0, 10);
  }
  function changePlan(rows, budget, change, links, identifier) {
    const plan = Array.isArray(rows) ? rows : [];
    if (change.type === 'distribute') {
      const value = amount(change.amount), total = cents(value), count = Number(change.count);
      if (value === null || !Number.isSafeInteger(total) || total < 0 || Math.abs(unit(total) - value) > 0.000001) throw Error('Indica un importe de contrato válido con hasta dos decimales.');
      if (!change.split) return { budget: unit(total), rows: plan };
      if (!dateValid(change.date) || !Number.isInteger(count) || count < 1 || count > 24) throw Error('Indica una fecha válida y entre 1 y 24 hitos.');
      const fixed = plan.filter(links), remainder = total - fixed.reduce((sum, row) => sum + cents(row.amount), 0), next = count - fixed.length;
      if (remainder < 0 || next < 0 || (remainder > 0 && next === 0) || (next > 0 && remainder < next)) {
        throw Error('El reparto debe cubrir los hitos ya facturados y dejar un importe positivo en cada hito nuevo.');
      }
      const part = next ? Math.floor(remainder / next) : 0;
      return { budget: unit(total), rows: [...fixed, ...Array.from({ length: next }, (_, index) => ({
        id: identifier(), concept: `${fixed.length + index + 1}º pago`, amount: unit(index === next - 1 ? remainder - part * index : part),
        due: shiftMonth(change.date, index),
      }))] };
    }
    const index = change.id != null ? plan.findIndex(row => String(row.id) === String(change.id)) : -1;
    if (change.id != null && index < 0) throw Error('El hito ya no está disponible.');
    if (change.type === 'remove' && index >= 0) return { budget, rows: plan.filter((_, position) => position !== index) };
    if (change.type !== 'edit' || index >= 0 && links(plan[index])) throw Error('No se puede editar un hito vinculado a una factura.');
    const concept = String(change.concept || '').trim(), value = amount(change.amount), minor = cents(value);
    if (!concept || concept.length > 200 || !Number.isSafeInteger(minor) || minor <= 0 || Math.abs(unit(minor) - value) > 0.000001 || change.date && !dateValid(change.date)) {
      throw Error('Revisa el concepto, el importe y la fecha prevista.');
    }
    const next = [...plan];
    if (index >= 0) next[index] = { ...next[index], concept, amount: unit(minor), due: change.date || '' };
    else next.push({ id: identifier(), concept, amount: unit(minor), due: change.date || '' });
    return { budget, rows: next };
  }
  function calculate({ entries, invoices, budget, forecast }, from = '', to = '') {
    const all = clean(entries).filter(row => amount(row.amount) !== null);
    const moves = all.filter(row => rangeMatches(row.postedAt, from, to));
    const income = moves.filter(row => row.channel === 'in');
    const expenses = moves.filter(row => row.channel === 'out');
    const billed = clean(invoices).filter(row => rangeMatches(row.date, from, to));
    const receiptAmounts = all.filter(row => row.channel === 'in').flatMap(row => {
      if (!from && !to) return [row.received];
      return (row.receipts || []).filter(receipt => rangeMatches(receipt.date, from, to)).map(receipt => receipt.amount);
    });
    const paymentAmounts = all.filter(row => row.channel === 'out').flatMap(row => {
      if (!from && !to) return [row.received ?? (row.status === 'Pagado' ? row.amount : 0)];
      return (row.receipts || []).filter(receipt => rangeMatches(receipt.date, from, to)).map(receipt => receipt.amount);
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
      invoiced: sum(billed), invoicedBase: billed.every(row => amount(row.base) !== null) ? sum(billed, row => row.base) : null,
      received: sum(receiptAmounts, value => value), due: sum(income, row => row.outstanding),
      receivedForEntries: sum(income, row => row.received),
      paid: sum(paymentAmounts, value => value), payables: sum(expenses, row => row.outstanding ?? (row.status === 'Pendiente' ? row.amount : 0)),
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
  return { calculate, csv, methods, balance, history, movementChange, expenseStatusChange, changePlan };
})();
if (typeof module !== 'undefined') module.exports = ModernoProjectFinance;
