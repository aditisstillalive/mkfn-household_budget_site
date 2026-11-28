// Transactions: all the money in and out for the month, with search, filters by type and category, add, edit,
// delete and CSV export. #/transactions?cat=<id> opens filtered to a category; ?new=expense|income opens the form.

import { state, view, category, saveTransaction, deleteTransaction } from '../store.js';
import { centsToInput, dayLabel, esc, money, monthLabel, parseMoney, todayIso } from '../format.js';
import { spendByCategory, txInMonth } from '../calc.js';
import { categoryOptions, confirmAction, download, field, openForm, toast } from '../ui.js';
import { txRow } from './transaction-row.js';

const filters = { q: '', type: 'all', cat: 'all', sort: 'newest' };

export function openTransactionForm(existing, type = 'expense') {
  const t = existing || { type, date: view.month === todayIso().slice(0, 7) ? todayIso() : `${view.month}-01`, amount: 0, payee: '', note: '' };
  const form = openForm({
    title: existing ? 'Edit transaction' : t.type === 'income' ? 'Add income' : 'Add expense',
    submit: existing ? 'Save changes' : 'Add',
    body: `<div class="seg" role="radiogroup" aria-label="Type">
        <label><input type="radio" name="type" value="expense"${t.type === 'expense' ? ' checked' : ''}><span>Expense</span></label>
        <label><input type="radio" name="type" value="income"${t.type === 'income' ? ' checked' : ''}><span>Income</span></label></div>
      <div class="field-row">
        ${field('Amount', `<input name="amount" inputmode="decimal" autocomplete="off" required value="${t.amount ? centsToInput(t.amount) : ''}" placeholder="0.00">`)}
        ${field('Date', `<input name="date" type="date" required value="${t.date}">`)}</div>
      ${field('Payee or source', `<input name="payee" maxlength="60" value="${esc(t.payee)}" placeholder="e.g. Greenleaf Market">`)}
      ${field('Category', `<select name="categoryId">${categoryOptions(t.type, t.categoryId)}</select>`)}
      ${field('Note', `<input name="note" maxlength="80" value="${esc(t.note)}" placeholder="Optional">`)}`,
    danger: existing ? { label: 'Delete', onClick: () => askDelete(existing) } : null,
    onSubmit: (d) => {
      const amount = parseMoney(d.amount);
      if (!(amount > 0)) return 'Enter an amount above zero.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return 'Pick a date.';
      saveTransaction({ ...(existing || {}), type: d.type, amount, date: d.date, payee: d.payee.trim(), categoryId: d.categoryId, note: d.note.trim() });
      toast(existing ? 'Transaction updated' : `${d.type === 'income' ? 'Income' : 'Expense'} of ${money(amount)} added`);
      return null;
    },
  });
  // Switching type swaps the category list.
  form.querySelectorAll('[name=type]').forEach((r) => r.addEventListener('change', () => {
    form.querySelector('[name=categoryId]').innerHTML = categoryOptions(r.value);
  }));
}

function askDelete(t) {
  confirmAction({
    title: 'Delete transaction?',
    message: `${t.payee || category(t.categoryId).name}, ${money(t.amount)} on ${dayLabel(t.date)}. This cannot be undone.`,
    onConfirm: () => {
      deleteTransaction(t.id);
      toast('Transaction deleted');
    },
  });
}

function filtered(month) {
  const q = filters.q.trim().toLowerCase();
  const list = txInMonth(month).filter((t) => {
    if (filters.type !== 'all' && t.type !== filters.type) return false;
    if (filters.cat !== 'all' && t.categoryId !== filters.cat) return false;
    if (q && !`${t.payee} ${t.note} ${category(t.categoryId).name}`.toLowerCase().includes(q)) return false;
    return true;
  });
  // The store keeps transactions newest first, with the latest entry first within a day; sorting is stable, so
  // "oldest" reverses that order and "largest" keeps it for equal amounts.
  if (filters.sort === 'oldest') return list.reverse();
  if (filters.sort === 'largest') return list.sort((a, b) => b.amount - a.amount);
  return list;
}

function exportCsv(list) {
  const rows = [['Date', 'Type', 'Category', 'Payee', 'Note', 'Amount']];
  for (const t of list) rows.push([t.date, t.type, category(t.categoryId).name, t.payee, t.note || '', (t.amount / 100).toFixed(2)]);
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  download(`tallyhouse-${view.month}.csv`, csv, 'text/csv');
  toast(`Exported ${list.length} transactions`);
}

/** Side panel: the month's spending per category; clicking one filters the list to it. */
function categoryPanel(month) {
  const rows = spendByCategory(month);
  const max = rows[0]?.amount || 1;
  return `<aside class="card cat-panel"><header class="card-head"><h2>By category</h2><span class="muted">tap to filter</span></header>
    <ul class="cat-filter">${rows
      .map((r) => `<li><button type="button" data-cat="${r.category.id}" class="${filters.cat === r.category.id ? 'on' : ''}" aria-pressed="${filters.cat === r.category.id}">
        <span class="cat-filter-top"><span><span class="swatch" style="background:${r.category.color}"></span> ${esc(r.category.name)}</span><b>${money(r.amount, { whole: true })}</b></span>
        <span class="cat-filter-bar"><span style="width:${((r.amount / max) * 100).toFixed(1)}%;background:${r.category.color}"></span></span></button></li>`)
      .join('') || '<li class="empty">No spending yet.</li>'}</ul></aside>`;
}

function summaryHtml(month, list) {
  const inSum = list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const outSum = list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  return `<span><small>${esc(monthLabel(month))}</small><b>${list.length}</b> transactions</span>
      <span><small>Money in</small><b class="in">${money(inSum)}</b></span>
      <span><small>Money out</small><b>${money(outSum)}</b></span>
      <span><small>Difference</small><b class="${inSum - outSum < 0 ? 'neg' : 'in'}">${money(inSum - outSum, { sign: true })}</b></span>
      <span class="spacer"></span>
      <div class="strip-actions">${filters.q || filters.type !== 'all' || filters.cat !== 'all' ? '<button type="button" class="btn btn-ghost btn-sm" data-action="clear">Clear filters</button>' : ''}
      <button type="button" class="btn btn-ghost btn-sm" data-action="export">Export CSV</button></div>`;
}

function listHtml(list) {
  if (!list.length) return '<p class="empty">No transactions match. Clear the filters or add one.</p>';
  if (filters.sort !== 'newest' && filters.sort !== 'oldest') {
    return `<ul class="tx-list">${list.map((t) => txRow(t, category(t.categoryId))).join('')}</ul>`;
  }
  const groups = new Map();
  for (const t of list) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  return [...groups]
    .map(([date, items]) => {
      const net = items.reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
      return `<h3 class="day-head"><span>${dayLabel(date)}</span><span>${money(net, { sign: true })}</span></h3>
        <ul class="tx-list">${items.map((t) => txRow(t, category(t.categoryId), { date: false })).join('')}</ul>`;
    })
    .join('');
}

export function render(root, params) {
  if (params.get('cat')) {
    filters.cat = params.get('cat');
    params.delete('cat');
  }
  const month = view.month;
  const list = filtered(month);
  const catOpts = state.categories
    .map((c) => `<option value="${c.id}"${filters.cat === c.id ? ' selected' : ''}>${esc(c.name)}</option>`)
    .join('');

  root.innerHTML = `<div class="toolbar">
      <input class="search" type="search" name="q" placeholder="Search payee, note or category" value="${esc(filters.q)}" aria-label="Search">
      <select name="type" aria-label="Type">
        <option value="all">In &amp; out</option><option value="expense"${filters.type === 'expense' ? ' selected' : ''}>Spending only</option>
        <option value="income"${filters.type === 'income' ? ' selected' : ''}>Income only</option></select>
      <select name="cat" aria-label="Category"><option value="all">All categories</option>${catOpts}</select>
      <select name="sort" aria-label="Sort">
        <option value="newest">Newest first</option><option value="oldest"${filters.sort === 'oldest' ? ' selected' : ''}>Oldest first</option>
        <option value="largest"${filters.sort === 'largest' ? ' selected' : ''}>Largest first</option></select>
      <span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="add-income">＋ Income</button>
      <button type="button" class="btn btn-primary" data-action="add-expense">＋ Expense</button>
    </div>
    <div class="summary-strip">${summaryHtml(month, list)}</div>
    <div class="tx-layout">
      <section class="card tx-card">${listHtml(list)}</section>
      ${categoryPanel(month)}
    </div>`;

  // Typing in search refreshes only the list and the totals, so the box itself (and any IME composition) is kept.
  const search = root.querySelector('.search');
  search.addEventListener('input', () => {
    filters.q = search.value;
    const now = filtered(month);
    root.querySelector('.summary-strip').innerHTML = summaryHtml(month, now);
    root.querySelector('.tx-card').innerHTML = listHtml(now);
  });
  for (const name of ['type', 'cat', 'sort']) {
    root.querySelector(`select[name=${name}]`).addEventListener('change', (e) => {
      filters[name] = e.target.value;
      render(root, params);
    });
  }
  root.querySelector('.summary-strip').addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'export') exportCsv(filtered(month));
    if (action === 'clear') {
      Object.assign(filters, { q: '', type: 'all', cat: 'all' });
      render(root, params);
    }
  });
  root.querySelector('[data-action=add-income]').addEventListener('click', () => openTransactionForm(null, 'income'));
  root.querySelector('[data-action=add-expense]').addEventListener('click', () => openTransactionForm(null, 'expense'));
  root.querySelector('.cat-filter').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    filters.cat = filters.cat === btn.dataset.cat ? 'all' : btn.dataset.cat;
    render(root, params);
  });
  root.querySelector('.tx-card').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const t = state.transactions.find((x) => x.id === btn.closest('.tx').dataset.id);
    if (!t) return;
    if (btn.dataset.action === 'edit') openTransactionForm(t);
    else askDelete(t);
  });

  const wantsNew = params.get('new');
  if (wantsNew) {
    params.delete('new');
    history.replaceState(null, '', '#/transactions');
    openTransactionForm(null, wantsNew === 'income' ? 'income' : 'expense');
  }
}
