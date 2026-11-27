// Bills: the household's recurring payments on a month calendar and as a checklist. Marking a bill paid records
// the payment as an expense in its category (and un-marking removes it); bills can be added, edited and deleted.

import { state, view, category, deleteBill, saveBill, toggleBillPaid } from '../store.js';
import { billsForMonth } from '../calc.js';
import { centsToInput, daysInMonth, esc, money, monthLabel, parseMoney, shortDate, todayIso } from '../format.js';
import { categoryOptions, confirmAction, field, openForm, toast } from '../ui.js';

function billForm(existing) {
  const b = existing || { name: '', amount: 0, dueDay: 1, categoryId: 'utilities', autopay: false };
  openForm({
    title: existing ? 'Edit bill' : 'New recurring bill',
    submit: existing ? 'Save' : 'Add bill',
    body: `${field('Name', `<input name="name" required maxlength="40" value="${esc(b.name)}" placeholder="e.g. Water">`)}
      <div class="field-row">
        ${field('Amount', `<input name="amount" inputmode="decimal" required value="${b.amount ? centsToInput(b.amount) : ''}" placeholder="0.00">`)}
        ${field('Due on day', `<input name="dueDay" type="number" min="1" max="31" required value="${b.dueDay}">`, 'Day of each month')}</div>
      ${field('Category', `<select name="categoryId">${categoryOptions('expense', b.categoryId)}</select>`)}
      <label class="check"><input type="checkbox" name="autopay"${b.autopay ? ' checked' : ''}> Paid automatically (autopay)</label>`,
    danger: existing ? {
      label: 'Delete bill',
      onClick: () => confirmAction({
        title: `Delete “${b.name}”?`,
        message: 'Past payments stay in Transactions; the bill stops appearing here.',
        onConfirm: () => {
          deleteBill(b.id);
          toast('Bill deleted');
        },
      }),
    } : null,
    onSubmit: (d) => {
      const amount = parseMoney(d.amount);
      const dueDay = Number(d.dueDay);
      if (!d.name.trim()) return 'Give the bill a name.';
      if (!(amount > 0)) return 'Enter the amount you usually pay.';
      if (!(Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31)) return 'The due day is a whole day of the month, 1 to 31.';
      saveBill({ ...(existing || {}), name: d.name.trim(), amount, dueDay, categoryId: d.categoryId, autopay: d.autopay });
      toast(existing ? 'Bill saved' : `Added ${d.name.trim()}`);
      return null;
    },
  });
}

function calendar(month, items) {
  const [y, m] = month.split('-').map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
  const days = daysInMonth(month);
  const today = todayIso();
  const byDay = new Map();
  for (const it of items) {
    const d = Number(it.date.slice(8));
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(it);
  }
  const cells = [];
  for (let i = 0; i < offset; i += 1) cells.push('<div class="cal-cell blank"></div>');
  for (let d = 1; d <= days; d += 1) {
    const iso = `${month}-${String(d).padStart(2, '0')}`;
    const due = byDay.get(d) || [];
    cells.push(`<div class="cal-cell${iso === today ? ' today' : ''}${due.length ? ' has' : ''}"><span class="cal-day">${d}</span>
      ${due.map((it) => `<span class="cal-bill ${it.paid ? 'paid' : it.overdue ? 'overdue' : ''}" style="--c:${category(it.bill.categoryId).color}" title="${esc(it.bill.name)} ${money(it.bill.amount)}">${esc(it.bill.name)}</span>`).join('')}</div>`);
  }
  return `<div class="cal" role="grid" aria-label="Bills in ${esc(monthLabel(month))}">
    ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="cal-head">${d}</div>`).join('')}${cells.join('')}</div>`;
}

export function render(root) {
  const month = view.month;
  const items = billsForMonth(month);
  const total = items.reduce((s, it) => s + it.bill.amount, 0);
  const paid = items.filter((it) => it.paid).reduce((s, it) => s + it.bill.amount, 0);
  const overdue = items.filter((it) => it.overdue);

  root.innerHTML = `<div class="kpis kpis-3">
      <article class="kpi"><h3>Bills in ${esc(monthLabel(month, 'short'))}</h3><p class="kpi-figure">${money(total, { whole: true })}</p><span class="delta">${items.length} recurring payments</span></article>
      <article class="kpi kpi-income"><h3>Paid</h3><p class="kpi-figure">${money(paid, { whole: true })}</p><span class="delta">${items.filter((i) => i.paid).length} of ${items.length} done</span></article>
      <article class="kpi ${overdue.length ? 'kpi-warn' : 'kpi-left'}"><h3>Still to pay</h3><p class="kpi-figure">${money(total - paid, { whole: true })}</p>
        <span class="delta">${overdue.length ? `${overdue.length} overdue` : 'Nothing overdue'}</span></article>
    </div>
    <div class="grid">
      <section class="card span-7"><header class="card-head"><h2>${esc(monthLabel(month))}</h2><span class="muted">Due dates</span></header>${calendar(month, items)}
        <p class="chart-key"><span class="key key-due"></span>Due <span class="key key-paid"></span>Paid <span class="key key-overdue"></span>Overdue</p></section>
      <section class="card span-5"><header class="card-head"><h2>Checklist</h2><button type="button" class="btn btn-primary btn-sm" data-action="new">＋ Bill</button></header>
        ${items.length ? `<ul class="bill-list">${items
          .map((it) => `<li data-id="${it.bill.id}" class="${it.paid ? 'is-paid' : ''}${it.overdue ? ' is-overdue' : ''}">
            <label class="paid-toggle"><input type="checkbox" data-action="paid"${it.paid ? ' checked' : ''} aria-label="Mark ${esc(it.bill.name)} paid"><span></span></label>
            <span class="bill-name"><b>${esc(it.bill.name)}</b><small>${shortDate(it.date)} · ${esc(category(it.bill.categoryId).name)}${it.bill.autopay ? ' · autopay' : ''}${it.overdue ? ' · <em>overdue</em>' : ''}</small></span>
            <b class="bill-amt">${money(it.bill.amount)}</b>
            <button type="button" class="icon-btn" data-action="edit" aria-label="Edit ${esc(it.bill.name)}">✎</button></li>`)
          .join('')}</ul>` : '<p class="empty">No recurring bills yet. Add rent, utilities and subscriptions so nothing sneaks up on you.</p>'}
        <p class="card-note">Ticking a bill records the payment in Transactions under its category, so your budget stays accurate.</p></section>
    </div>`;

  root.querySelector('[data-action=new]').addEventListener('click', () => billForm(null));
  root.querySelector('.bill-list')?.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const bill = state.bills.find((b) => b.id === el.closest('li').dataset.id);
    if (el.dataset.action === 'edit') billForm(bill);
  });
  root.querySelector('.bill-list')?.addEventListener('change', (e) => {
    if (e.target.dataset.action !== 'paid') return;
    const bill = state.bills.find((b) => b.id === e.target.closest('li').dataset.id);
    const wasPaid = bill.paid.includes(month);
    toggleBillPaid(bill.id, month);
    toast(wasPaid ? `${bill.name} marked unpaid` : `${bill.name} paid: ${money(bill.amount)} recorded`);
  });
}
