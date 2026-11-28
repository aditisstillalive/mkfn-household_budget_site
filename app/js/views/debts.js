// Debts: what the household owes, a payoff plan and what an extra payment each month buys. Pick avalanche (highest
// interest first) or snowball (smallest balance first), see the debt-free date, the interest paid and the order the
// debts clear in; record payments, add, edit or delete debts.

import { state, deleteDebt, payDebt, saveDebt } from '../store.js';
import { planPayoff } from '../payoff.js';
import { trendLine } from '../charts.js';
import { addMonths, centsToInput, currentMonth, esc, money, monthLabel, parseMoney } from '../format.js';
import { confirmAction, field, openForm, toast } from '../ui.js';

const plan = { extra: 15000, strategy: 'avalanche' };

function debtForm(existing) {
  const d = existing || { name: '', balance: 0, apr: 0, minPayment: 0, color: '#6d4c7d' };
  openForm({
    title: existing ? 'Edit debt' : 'Add a debt',
    submit: existing ? 'Save' : 'Add debt',
    body: `${field('Name', `<input name="name" required maxlength="40" value="${esc(d.name)}" placeholder="e.g. Store card">`)}
      <div class="field-row">
        ${field('Balance owed', `<input name="balance" inputmode="decimal" required value="${d.balance ? centsToInput(d.balance) : ''}" placeholder="0.00">`)}
        ${field('Interest rate (APR %)', `<input name="apr" inputmode="decimal" required value="${d.apr || ''}" placeholder="e.g. 19.9">`)}</div>
      <div class="field-row">
        ${field('Minimum payment', `<input name="minPayment" inputmode="decimal" required value="${d.minPayment ? centsToInput(d.minPayment) : ''}" placeholder="0.00">`, 'Per month')}
        ${field('Colour', `<input name="color" type="color" value="${d.color}">`)}</div>`,
    danger: existing ? {
      label: 'Delete debt',
      onClick: () => confirmAction({
        title: `Delete “${d.name}”?`,
        message: 'It leaves the plan. Payments you recorded stay in Transactions.',
        onConfirm: () => {
          deleteDebt(d.id);
          toast('Debt deleted');
        },
      }),
    } : null,
    onSubmit: (v) => {
      const balance = parseMoney(v.balance);
      const apr = Number(String(v.apr).replace(',', '.'));
      const minPayment = parseMoney(v.minPayment);
      if (!v.name.trim()) return 'Name the debt.';
      if (!(balance >= 0)) return 'Enter the balance owed.';
      if (!(apr >= 0 && apr < 100)) return 'Enter the yearly interest rate, like 19.9.';
      if (!(minPayment > 0)) return 'Enter the minimum monthly payment.';
      saveDebt({ ...(existing || {}), name: v.name.trim(), balance, apr, minPayment, color: v.color });
      toast(existing ? 'Debt saved' : `Added ${v.name.trim()}`);
      return null;
    },
  });
}

function payForm(debt) {
  openForm({
    title: `Pay ${debt.name}`,
    submit: 'Record payment',
    body: field('Amount paid', `<input name="amount" inputmode="decimal" required value="${centsToInput(debt.minPayment)}">`,
      'Lowers the balance and is logged under Debt payments.'),
    onSubmit: (v) => {
      const cents = parseMoney(v.amount);
      if (!(cents > 0)) return 'Enter an amount above zero.';
      const applied = payDebt(debt.id, cents);
      toast(applied < cents ? `${money(applied)} paid: ${debt.name} is cleared` : `${money(applied)} paid toward ${debt.name}`);
      return null;
    },
  });
}

function describe(result) {
  if (!result.feasible) return 'never, since the payments do not cover the interest';
  return `${monthLabel(addMonths(currentMonth(), result.months))} (${result.months} months)`;
}

export function render(root) {
  const debts = state.debts.filter((d) => d.balance > 0);
  const owed = debts.reduce((s, d) => s + d.balance, 0);
  const minimums = debts.reduce((s, d) => s + d.minPayment, 0);
  const chosen = planPayoff(debts, plan.extra, plan.strategy);
  const other = planPayoff(debts, plan.extra, plan.strategy === 'avalanche' ? 'snowball' : 'avalanche');
  const minOnly = planPayoff(debts, 0, plan.strategy);
  const now = currentMonth();
  const step = Math.max(1, Math.ceil(chosen.totals.length / 12));
  const points = chosen.totals
    .map((amount, i) => ({ month: addMonths(now, i), amount }))
    .filter((_, i, all) => i % step === 0 || i === all.length - 1);
  const clearedAt = new Map(chosen.cleared.map((c) => [c.id, c.month]));
  const ordered = [...state.debts].sort((a, b) => (clearedAt.get(a.id) ?? 9999) - (clearedAt.get(b.id) ?? 9999));

  root.innerHTML = `<div class="kpis">
      <article class="kpi kpi-spent"><h3>Total owed</h3><p class="kpi-figure">${money(owed, { whole: true })}</p><span class="delta">across ${debts.length} debt${debts.length === 1 ? '' : 's'}</span></article>
      <article class="kpi"><h3>Minimums</h3><p class="kpi-figure">${money(minimums, { whole: true })}</p><span class="delta">a month, before extra</span></article>
      <article class="kpi kpi-save"><h3>Debt-free</h3><p class="kpi-figure">${debts.length ? (chosen.feasible ? esc(monthLabel(addMonths(now, chosen.months), 'short')) : 'Never') : 'Now'}</p>
        <span class="delta">${debts.length ? `with ${money(minimums + plan.extra, { whole: true })} a month` : 'Nothing owed'}</span></article>
      <article class="kpi kpi-left"><h3>Extra saves</h3>${!debts.length
        ? '<p class="kpi-figure">—</p><span class="delta">Nothing owed</span>'
        : !chosen.feasible
          ? '<p class="kpi-figure">—</p><span class="delta">this plan never clears the debt: raise the extra amount</span>'
          : !minOnly.feasible
            ? '<p class="kpi-figure">Everything</p><span class="delta">minimums alone would never clear these debts</span>'
            : `<p class="kpi-figure">${money(Math.max(0, minOnly.interest - chosen.interest), { whole: true })}</p>
        <span class="delta">interest vs paying minimums only, ${minOnly.months - chosen.months} months sooner</span>`}</article>
    </div>
    <div class="grid">
      <section class="card span-7"><header class="card-head"><h2>Payoff plan</h2><span class="muted">combined balance</span></header>
        <form class="plan-controls" id="plan-form">
          <label class="field"><span class="field-label">Extra each month</span><input name="extra" inputmode="decimal" value="${centsToInput(plan.extra)}"></label>
          <div class="seg" role="radiogroup" aria-label="Strategy">
            <label><input type="radio" name="strategy" value="avalanche"${plan.strategy === 'avalanche' ? ' checked' : ''}><span>Avalanche</span></label>
            <label><input type="radio" name="strategy" value="snowball"${plan.strategy === 'snowball' ? ' checked' : ''}><span>Snowball</span></label></div>
          <button type="submit" class="btn btn-ghost btn-sm">Update plan</button>
        </form>
        ${debts.length ? trendLine(points, { color: 'var(--spend)', height: 200, years: true }) : '<p class="empty">No debts. Keep it that way: pay cards in full each month.</p>'}
        ${debts.length ? `<p class="card-note"><b>${plan.strategy === 'avalanche' ? 'Avalanche' : 'Snowball'}:</b> debt-free by ${esc(describe(chosen))}, ${money(chosen.interest, { whole: true })} in interest.
          ${other.months === chosen.months && other.interest === chosen.interest
            ? `${plan.strategy === 'avalanche' ? 'Snowball' : 'Avalanche'} gives the same result here: the same debt comes first either way.`
            : `${plan.strategy === 'avalanche' ? 'Snowball' : 'Avalanche'} would take ${other.feasible ? `${other.months} months and ${money(other.interest, { whole: true })} in interest` : 'longer'}.`}</p>` : ''}</section>
      <section class="card span-5 card-tint"><header class="card-head"><h2>Which method?</h2></header>
        <ul class="insights">
          <li class="tone-good"><p>Avalanche pays the highest rate first.</p><small>It costs the least interest. Best when you can stay motivated without quick wins.</small></li>
          <li class="tone-info"><p>Snowball clears the smallest balance first.</p><small>Each paid-off debt frees its minimum for the next. Good for momentum.</small></li>
          <li class="tone-warn"><p>Card interest is usually the costliest money you owe.</p><small>Keep paying at least the minimum on every debt and never add new card spending you can't clear that month.</small></li>
        </ul></section>
    </div>
    <div class="toolbar"><h2 class="section-title">Your debts, in payoff order</h2><span class="spacer"></span>
      <button type="button" class="btn btn-primary" data-action="new">＋ Debt</button></div>
    <div class="goal-grid">${ordered
      .map((d, i) => `<article class="card goal debt" data-id="${d.id}" style="--c:${d.color}">
        <header class="goal-head"><span class="debt-rank">${d.balance > 0 ? i + 1 : '✓'}</span><div><h2>${esc(d.name)}</h2>
          <p class="goal-figs"><b>${money(d.balance)}</b></p><p class="muted">${d.apr}% APR · ${money(d.minPayment, { whole: true })} minimum</p></div></header>
        <p class="goal-plan${d.balance ? '' : ' good'}">${d.balance
          ? clearedAt.has(d.id) ? `Paid off in ${esc(monthLabel(addMonths(now, clearedAt.get(d.id))))} on this plan.` : 'Not cleared on this plan. Raise the extra amount.'
          : 'Paid off. Well done.'}</p>
        <footer class="goal-actions"><button type="button" class="btn btn-primary btn-sm" data-action="pay"${d.balance ? '' : ' disabled'}>Record payment</button>
          <span class="spacer"></span><button type="button" class="icon-btn" data-action="edit" aria-label="Edit ${esc(d.name)}">✎</button></footer></article>`)
      .join('') || '<p class="empty card">No debts recorded.</p>'}</div>`;

  const form = root.querySelector('#plan-form');
  const update = () => {
    const extra = parseMoney(form.extra.value || '0');
    if (Number.isNaN(extra) || extra < 0) {
      toast('Extra payment must be zero or more');
      return;
    }
    plan.extra = extra;
    plan.strategy = form.querySelector('[name=strategy]:checked').value;
    render(root);
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    update();
  });
  form.querySelectorAll('[name=strategy]').forEach((r) => r.addEventListener('change', update));
  root.querySelector('[data-action=new]').addEventListener('click', () => debtForm(null));
  root.querySelector('.goal-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const debt = state.debts.find((d) => d.id === btn.closest('.debt').dataset.id);
    if (btn.dataset.action === 'pay') payForm(debt);
    else debtForm(debt);
  });
}
