// Budgets: the monthly plan per category against what was actually spent. Limits are edited in place; categories
// can be added, renamed, recoloured, regrouped or removed; "Use 3-month averages" fills the plan from history.
// A needs/wants/savings card compares the month with the 50/30/20 guideline.

import {
  state, view, addCategory, deleteCategory, expenseCategories, replaceBudgets, setBudget, updateCategory,
} from '../store.js';
import { budgetRows, budgetTotals, categoryAverages, groupSplit, monthProgress, monthTotals } from '../calc.js';
import { budgetBar } from '../charts.js';
import { centsToInput, esc, money, monthLabel, parseMoney, percent } from '../format.js';
import { confirmAction, field, openForm, toast } from '../ui.js';

const GROUPS = { needs: 'Needs', wants: 'Wants', savings: 'Savings' };
const STATUS = { ok: 'On track', over: 'Over', fast: 'Spending fast', unplanned: 'No budget' };
const PALETTE = ['#1f4e5f', '#d9822b', '#3d8fa6', '#8c5e9e', '#c0577a', '#2a9d8f', '#e76f51', '#e9b44c', '#7d8c3c', '#b56576'];

function categoryForm(existing) {
  const c = existing || { name: '', kind: 'expense', group: 'wants', color: PALETTE[state.categories.length % PALETTE.length] };
  const others = state.categories.filter((x) => x.kind === c.kind && x.id !== c.id);
  const form = openForm({
    title: existing ? `Edit “${c.name}”` : 'New category',
    submit: existing ? 'Save' : 'Add category',
    body: `${field('Name', `<input name="name" required maxlength="32" value="${esc(c.name)}">`)}
      <div class="field-row">
      ${existing ? '' : field('Kind', '<select name="kind"><option value="expense">Spending</option><option value="income">Income</option></select>')}
      ${c.kind === 'expense' ? field('Group', `<select name="group">${Object.entries(GROUPS).map(([k, v]) => `<option value="${k}"${c.group === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`) : ''}
      ${field('Colour', `<input name="color" type="color" value="${c.color}">`)}</div>
      ${existing ? '' : field('Monthly budget', '<input name="budget" inputmode="decimal" placeholder="0.00">', 'Optional; leave blank for no limit.')}`,
    danger: existing && others.length
      ? {
        label: 'Delete category',
        onClick: () => confirmAction({
          title: `Delete “${c.name}”?`,
          message: `Its transactions and bills move to “${others[0].name}”, so no history is lost.`,
          onConfirm: () => {
            deleteCategory(c.id, others[0].id);
            toast('Category deleted');
          },
        }),
      }
      : null,
    onSubmit: (d) => {
      const name = d.name.trim();
      if (!name) return 'Give the category a name.';
      if (existing) {
        updateCategory(c.id, { name, color: d.color, ...(c.kind === 'expense' ? { group: d.group } : {}) });
        toast('Category saved');
      } else {
        const cents = d.kind === 'expense' && d.budget.trim() ? parseMoney(d.budget) : 0;
        if (Number.isNaN(cents) || cents < 0) return 'Enter the monthly budget as a number, like 250, or leave it blank.';
        const id = addCategory({ name, kind: d.kind, group: d.group || 'wants', color: d.color });
        if (cents > 0) setBudget(id, cents);
        toast(`Added ${name}`);
      }
      return null;
    },
  });
  // Income categories have no group or budget, so those fields hide when Kind is Income.
  const kind = form.querySelector('[name=kind]');
  kind?.addEventListener('change', () => {
    for (const name of ['group', 'budget']) form.querySelector(`[name=${name}]`).closest('.field').hidden = kind.value === 'income';
  });
}

function splitCard(month) {
  const split = groupSplit(month);
  return `<section class="card"><header class="card-head"><h2>Needs, wants &amp; savings</h2><span class="muted">vs 50 / 30 / 20</span></header>
    <div class="split-bar">${split.map((s) => `<span class="split-${s.key}" style="flex:${Math.max(0.02, s.share)}" title="${s.label} ${percent(s.share)}"></span>`).join('')}</div>
    <ul class="split-list">${split
      .map((s) => {
        const diff = s.share - s.guide;
        const verdict = s.key === 'savings'
          ? (diff >= 0 ? 'ahead of guideline' : `${percent(-diff)} short`)
          : (diff <= 0 ? 'within guideline' : `${percent(diff)} above`);
        return `<li><span class="swatch split-${s.key}"></span><b>${s.label}</b><span>${money(s.amount, { whole: true })} · ${percent(s.share)}</span><small class="${(s.key === 'savings' ? diff >= 0 : diff <= 0) ? 'good' : 'bad'}">${verdict}</small></li>`;
      })
      .join('')}</ul>
    <p class="card-note">The 50/30/20 rule is a starting point: about half of take-home pay on needs, under a third on wants, and at least a fifth saved or used to pay down debt (anything left unspent counts here too). Change a category's group with its ✎ button.</p></section>`;
}

export function render(root) {
  const month = view.month;
  const rows = budgetRows(month);
  const byId = new Map(rows.map((r) => [r.category.id, r]));
  const totals = budgetTotals(month);
  const income = monthTotals(month).income;
  const unassigned = income - totals.budget;
  const pace = monthProgress(month);
  const averages = categoryAverages(month, 3);

  const lines = expenseCategories()
    .map((c) => {
      const r = byId.get(c.id) || { budget: 0, actual: 0, remaining: 0, status: 'ok', used: 0 };
      const avg = averages.get(c.id) || 0;
      return `<tr data-id="${c.id}">
        <th scope="row"><span class="swatch" style="background:${c.color}"></span><a href="#/transactions?cat=${c.id}">${esc(c.name)}</a><small>${GROUPS[c.group] || ''}</small></th>
        <td class="num"><input class="budget-input" inputmode="decimal" aria-label="Budget for ${esc(c.name)}" value="${r.budget ? centsToInput(r.budget) : ''}" placeholder="—"></td>
        <td class="num" data-label="Spent">${money(r.actual)}</td>
        <td class="num ${r.remaining < 0 ? 'neg' : ''}" data-label="Left">${r.budget ? money(r.remaining) : '—'}</td>
        <td class="bar-cell">${budgetBar(r.actual, r.budget, { pace, color: c.color })}<span class="status status-${r.status}">${r.budget || r.actual ? STATUS[r.status] : 'Unused'}</span></td>
        <td class="num muted">${avg ? money(avg, { whole: true }) : '—'}</td>
        <td><button type="button" class="icon-btn" data-action="edit-cat" aria-label="Edit ${esc(c.name)}">✎</button></td></tr>`;
    })
    .join('')
    // Spending under a category that no longer exists still counts in the totals, so it gets a row too.
    + rows.filter((r) => !expenseCategories().some((c) => c.id === r.category.id))
      .map((r) => `<tr class="orphan">
        <th scope="row"><span class="swatch" style="background:${r.category.color}"></span><a href="#/transactions?cat=${esc(r.category.id)}">${esc(r.category.name)}</a><small>No category</small></th>
        <td class="num muted">—</td><td class="num" data-label="Spent">${money(r.actual)}</td><td class="num" data-label="Left">—</td>
        <td class="bar-cell"><span class="status status-unplanned">${STATUS.unplanned}</span></td><td class="num muted">—</td><td></td></tr>`)
      .join('');

  root.innerHTML = `<div class="kpis kpis-3">
      <article class="kpi"><h3>Income in ${esc(monthLabel(month, 'short'))}</h3><p class="kpi-figure">${money(income, { whole: true })}</p><span class="delta">from transactions</span></article>
      <article class="kpi"><h3>Budgeted</h3><p class="kpi-figure">${money(totals.budget, { whole: true })}</p><span class="delta">${money(totals.actual, { whole: true })} spent · ${percent(totals.used)}</span></article>
      <article class="kpi ${unassigned < 0 ? 'kpi-warn' : 'kpi-left'}"><h3>${unassigned >= 0 ? 'Not yet assigned' : 'Over-assigned'}</h3><p class="kpi-figure">${money(Math.abs(unassigned), { whole: true })}</p>
        <span class="delta">${unassigned >= 0 ? 'Give it a job: a goal or a buffer.' : 'The plan spends more than came in.'}</span></article>
    </div>
    <div class="toolbar">
      <p class="muted toolbar-text">Type a new limit and press Enter. Limits apply to every month.</p><span class="spacer"></span>
      <button type="button" class="btn btn-ghost" data-action="averages">Use 3-month averages</button>
      <button type="button" class="btn btn-primary" data-action="new-cat">＋ Category</button>
    </div>
    <section class="card table-card"><div class="table-scroll"><table class="budget-table">
      <thead><tr><th scope="col">Category</th><th scope="col" class="num">Budget</th><th scope="col" class="num">Spent</th><th scope="col" class="num">Left</th>
        <th scope="col">Progress</th><th scope="col" class="num">3-mo avg</th><th scope="col"><span class="sr">Edit</span></th></tr></thead>
      <tbody>${lines}</tbody>
      <tfoot><tr><th scope="row">Total</th><td class="num">${money(totals.budget)}</td><td class="num" data-label="Spent">${money(totals.actual)}</td>
        <td class="num ${totals.remaining < 0 ? 'neg' : ''}" data-label="Left">${money(totals.remaining)}</td><td colspan="3">${budgetBar(totals.actual, totals.budget, { pace })}</td></tr></tfoot>
    </table></div></section>
    ${splitCard(month)}`;

  root.querySelectorAll('.budget-input').forEach((input) => {
    const commit = () => {
      const id = input.closest('tr').dataset.id;
      const cents = input.value.trim() === '' ? 0 : parseMoney(input.value);
      if (Number.isNaN(cents) || cents < 0) {
        toast('Budgets need a number, like 250 or 99.50');
        input.value = state.budgets[id] ? centsToInput(state.budgets[id]) : '';
        return;
      }
      if ((state.budgets[id] || 0) === cents) return;
      setBudget(id, cents);
      toast(cents ? `Budget set to ${money(cents)}` : 'Budget removed');
    };
    input.addEventListener('change', commit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
    });
  });
  root.querySelector('[data-action=new-cat]').addEventListener('click', () => categoryForm(null));
  root.querySelectorAll('[data-action=edit-cat]').forEach((b) => b.addEventListener('click', () => {
    categoryForm(state.categories.find((c) => c.id === b.closest('tr').dataset.id));
  }));
  root.querySelector('[data-action=averages]').addEventListener('click', () => {
    if (!averages.size) {
      toast('Not enough history yet for averages');
      return;
    }
    confirmAction({
      title: 'Use 3-month averages?',
      message: 'Every budget is replaced by what you spent on average in the three months before this one, rounded up to the next 10.',
      confirm: 'Replace budgets',
      onConfirm: () => {
        const next = {};
        for (const [id, v] of averages) next[id] = Math.ceil(v / 1000) * 1000;
        replaceBudgets(next);
        toast('Budgets set from your averages');
      },
    });
  });
}
