// One transaction as a list row, shared by Overview and Transactions.

import { esc, money, shortDate } from '../format.js';

/** `date: false` leaves the date out, for lists that already group rows under a day heading. */
export function txRow(t, cat, { actions = true, date = true } = {}) {
  const income = t.type === 'income';
  return `<li class="tx" data-id="${t.id}">
    <span class="tx-icon" style="--c:${cat.color}">${esc(cat.name.slice(0, 1))}</span>
    <span class="tx-main"><b>${esc(t.payee || cat.name)}</b><small>${esc(cat.name)}${date ? ` · ${shortDate(t.date)}` : ''}${t.note ? ` · ${esc(t.note)}` : ''}</small></span>
    <b class="tx-amt ${income ? 'in' : ''}">${income ? '+' : '−'}${money(t.amount)}</b>
    ${actions ? `<span class="tx-actions"><button type="button" class="icon-btn" data-action="edit" aria-label="Edit ${esc(t.payee)}">✎</button>
      <button type="button" class="icon-btn" data-action="delete" aria-label="Delete ${esc(t.payee)}">🗑</button></span>` : ''}
  </li>`;
}
