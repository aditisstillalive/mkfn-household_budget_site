// Savings goals: what the household is saving toward, how far along each is, and the monthly amount that reaches
// it by its target date. Add money (logged as a savings transfer), take money out, edit or delete a goal.

import { state, contributeToGoal, deleteGoal, saveGoal } from '../store.js';
import { ring } from '../charts.js';
import { addMonths, centsToInput, currentMonth, esc, money, monthLabel, parseMoney } from '../format.js';
import { confirmAction, field, openForm, toast } from '../ui.js';

function monthsBetween(from, to) {
  const [y1, m1] = from.split('-').map(Number);
  const [y2, m2] = to.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

function goalForm(existing) {
  const g = existing || { name: '', target: 0, saved: 0, due: addMonths(currentMonth(), 12), color: '#2f6b4f' };
  openForm({
    title: existing ? 'Edit goal' : 'New savings goal',
    submit: existing ? 'Save' : 'Add goal',
    body: `${field('What are you saving for?', `<input name="name" required maxlength="40" value="${esc(g.name)}" placeholder="e.g. New boiler">`)}
      <div class="field-row">
        ${field('Target', `<input name="target" inputmode="decimal" required value="${g.target ? centsToInput(g.target) : ''}" placeholder="0.00">`)}
        ${field('Saved so far', `<input name="saved" inputmode="decimal" value="${centsToInput(g.saved)}">`)}</div>
      <div class="field-row">
        ${field('Target month', `<input name="due" type="month" required value="${g.due}">`)}
        ${field('Colour', `<input name="color" type="color" value="${g.color}">`)}</div>`,
    danger: existing ? {
      label: 'Delete goal',
      onClick: () => confirmAction({
        title: `Delete “${g.name}”?`,
        message: 'The goal is removed. Transfers you already made stay in Transactions.',
        onConfirm: () => {
          deleteGoal(g.id);
          toast('Goal deleted');
        },
      }),
    } : null,
    onSubmit: (d) => {
      const target = parseMoney(d.target);
      const saved = d.saved.trim() ? parseMoney(d.saved) : 0;
      if (!d.name.trim()) return 'Name the goal.';
      if (!(target > 0)) return 'Set a target above zero.';
      if (Number.isNaN(saved) || saved < 0) return 'Saved so far must be zero or more.';
      if (!/^\d{4}-\d{2}$/.test(d.due)) return 'Pick a target month.';
      saveGoal({ ...(existing || {}), name: d.name.trim(), target, saved, due: d.due, color: d.color });
      toast(existing ? 'Goal saved' : `Goal “${d.name.trim()}” added`);
      return null;
    },
  });
}

function moneyForm(goal, direction) {
  const adding = direction > 0;
  openForm({
    title: adding ? `Add to ${goal.name}` : `Take from ${goal.name}`,
    submit: adding ? 'Add money' : 'Withdraw',
    body: `${field('Amount', '<input name="amount" inputmode="decimal" required placeholder="0.00">',
      adding ? 'Recorded today as a savings transfer, so it counts in your budget.' : `Up to ${money(goal.saved)}.`)}`,
    onSubmit: (d) => {
      const cents = parseMoney(d.amount);
      if (!(cents > 0)) return 'Enter an amount above zero.';
      if (!adding && cents > goal.saved) return `Only ${money(goal.saved)} is saved in this goal.`;
      contributeToGoal(goal.id, cents * direction);
      toast(adding ? `${money(cents)} added to ${goal.name}` : `${money(cents)} taken from ${goal.name}`);
      return null;
    },
  });
}

export function render(root) {
  const now = currentMonth();
  const totalSaved = state.goals.reduce((s, g) => s + g.saved, 0);
  const totalTarget = state.goals.reduce((s, g) => s + g.target, 0);
  const monthlyNeed = state.goals.reduce((s, g) => {
    const left = Math.max(0, g.target - g.saved);
    return s + (left ? left / Math.max(1, monthsBetween(now, g.due)) : 0);
  }, 0);

  root.innerHTML = `<div class="kpis kpis-3">
      <article class="kpi kpi-income"><h3>Saved across goals</h3><p class="kpi-figure">${money(totalSaved, { whole: true })}</p><span class="delta">of ${money(totalTarget, { whole: true })} in targets</span></article>
      <article class="kpi"><h3>Needed each month</h3><p class="kpi-figure">${money(monthlyNeed, { whole: true })}</p><span class="delta">to hit every target date</span></article>
      <article class="kpi kpi-left"><h3>Savings budget</h3><p class="kpi-figure">${money(state.budgets.savings || 0, { whole: true })}</p>
        <span class="delta">${(state.budgets.savings || 0) >= monthlyNeed ? 'Covers what the goals need' : `${money(monthlyNeed - (state.budgets.savings || 0), { whole: true })} short each month`}</span></article>
    </div>
    <div class="toolbar"><p class="muted toolbar-text">A goal with a date turns a wish into a monthly amount.</p><span class="spacer"></span>
      <button type="button" class="btn btn-primary" data-action="new">＋ Goal</button></div>
    <div class="goal-grid">${state.goals
      .map((g) => {
        const left = Math.max(0, g.target - g.saved);
        const months = monthsBetween(now, g.due);
        const perMonth = left ? left / Math.max(1, months) : 0;
        const plan = left === 0
          ? '<p class="goal-plan good">Reached. Time to celebrate, or set the next one.</p>'
          : months < 0
            ? `<p class="goal-plan bad">Target month has passed with ${money(left, { whole: true })} to go. Pick a new date.</p>`
            : months === 0
              ? `<p class="goal-plan">Save the last <b>${money(left, { whole: true })}</b> this month to reach it by ${esc(monthLabel(g.due))}.</p>`
              : `<p class="goal-plan">Save <b>${money(perMonth, { whole: true })}</b> a month for ${months} month${months === 1 ? '' : 's'} to reach it by ${esc(monthLabel(g.due))}.</p>`;
        return `<article class="card goal" data-id="${g.id}">
          <header class="goal-head">${ring(g.target ? g.saved / g.target : 0, g.color, { size: 84, label: `${g.name}: ${g.target ? Math.round((g.saved / g.target) * 100) : 0}%` })}
            <div><h2>${esc(g.name)}</h2><p class="goal-figs"><b>${money(g.saved, { whole: true })}</b> of ${money(g.target, { whole: true })}</p>
            <p class="muted">${money(left, { whole: true })} to go · by ${esc(monthLabel(g.due, 'short'))}</p></div></header>
          ${plan}
          <footer class="goal-actions"><button type="button" class="btn btn-primary btn-sm" data-action="add">＋ Add money</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="take"${g.saved ? '' : ' disabled'}>Withdraw</button>
            <span class="spacer"></span><button type="button" class="icon-btn" data-action="edit" aria-label="Edit ${esc(g.name)}">✎</button></footer>
        </article>`;
      })
      .join('') || '<p class="empty card">No goals yet. An emergency fund of three months of essentials is a good first one.</p>'}</div>`;

  root.querySelector('[data-action=new]').addEventListener('click', () => goalForm(null));
  root.querySelector('.goal-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const goal = state.goals.find((g) => g.id === btn.closest('.goal').dataset.id);
    if (btn.dataset.action === 'add') moneyForm(goal, 1);
    else if (btn.dataset.action === 'take') moneyForm(goal, -1);
    else goalForm(goal);
  });
}
