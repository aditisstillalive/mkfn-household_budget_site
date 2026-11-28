// Overview: the month at a glance. Income, spending, what is left of the plan and the savings rate; budget against
// actual for the biggest categories; where the money went; spending pace; bills due soon; six months of cash flow;
// pointers on what to do next; recent transactions and goals.

import { state, view, category } from '../store.js';
import {
  budgetRows, budgetTotals, cashflow, dailyCumulative, groupSplit, insights, monthProgress, monthTotals,
  spendByCategory, upcomingBills,
} from '../calc.js';
import { budgetBar, cashflowBars, donut, paceChart, ring } from '../charts.js';
import { addMonths, currentMonth, dayMonth, daysInMonth, esc, money, monthLabel, percent } from '../format.js';
import { txRow } from './transaction-row.js';

function delta(now, before, { goodWhenUp, label }) {
  if (!before) return '<span class="delta">—</span>';
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return `<span class="delta">Level ${label.replace('vs', 'with')}</span>`;
  const up = change >= 0;
  const good = up === goodWhenUp;
  return `<span class="delta ${good ? 'good' : 'bad'}">${up ? '▲' : '▼'} ${percent(Math.abs(change))} ${label}</span>`;
}

function kpis(month) {
  const t = monthTotals(month);
  // Mid-month, compare with the same share of last month so a payday still to come does not look like a drop. The
  // share is scaled to last month's length, and the last day of this month compares with all of last month.
  const partial = month === currentMonth();
  const before = addMonths(month, -1);
  const prev = monthTotals(before, partial ? Math.round(monthProgress(month) * daysInMonth(before)) : 31);
  const label = partial ? 'vs this point last month' : 'vs last month';
  const b = budgetTotals(month);
  const progress = monthProgress(month);
  return `<div class="kpis">
    <article class="kpi kpi-income"><h3>Income</h3><p class="kpi-figure">${money(t.income, { whole: true })}</p>${delta(t.income, prev.income, { goodWhenUp: true, label })}</article>
    <article class="kpi kpi-spent"><h3>Spent</h3><p class="kpi-figure">${money(t.spent, { whole: true })}</p>${delta(t.spent, prev.spent, { goodWhenUp: false, label })}</article>
    <article class="kpi kpi-left"><h3>${b.remaining >= 0 ? 'Left in budget' : 'Over budget'}</h3><p class="kpi-figure">${money(Math.abs(b.remaining), { whole: true })}</p>
      <span class="delta">${percent(b.used)} of ${money(b.budget, { whole: true })} used${progress < 1 ? ` · ${percent(progress)} of month gone` : ''}</span></article>
    <article class="kpi kpi-save"><h3>Kept this month</h3><p class="kpi-figure">${percent(t.savingsRate)}</p>
      <span class="delta">${money(t.saved, { whole: true })} to savings &amp; debt · ${money(t.net, { whole: true, sign: true })} net</span></article>
  </div>`;
}

function budgetCard(month) {
  const rows = budgetRows(month).filter((r) => r.budget).sort((a, b) => b.budget - a.budget).slice(0, 7);
  const pace = monthProgress(month);
  if (!rows.length) {
    return `<section class="card span-7"><header class="card-head"><h2>Budget vs actual</h2><a href="#/budgets">Budgets →</a></header>
      <p class="empty">No monthly limits set yet. <a href="#/budgets">Set a budget</a> for each category, or fill the plan from
      your three-month averages, and this card tracks spending against it.</p></section>`;
  }
  return `<section class="card span-7"><header class="card-head"><h2>Budget vs actual</h2><a href="#/budgets">All budgets →</a></header>
    <ul class="budget-list">${rows
      .map((r) => `<li><a href="#/transactions?cat=${r.category.id}" class="budget-line">
        <span class="swatch" style="background:${r.category.color}"></span><span class="budget-name">${esc(r.category.name)}</span>
        <span class="budget-figs"><b>${money(r.actual, { whole: true })}</b> / ${money(r.budget, { whole: true })}</span>
        ${budgetBar(r.actual, r.budget, { pace, color: r.category.color })}
        <span class="budget-left ${r.remaining < 0 ? 'neg' : ''}">${r.remaining < 0 ? `${money(-r.remaining, { whole: true })} over` : `${money(r.remaining, { whole: true })} left`}</span></a></li>`)
      .join('')}</ul>
    <p class="legend-note"><span class="pace-tick-key"></span> marks where an even pace would put you today.</p></section>`;
}

function whereCard(month) {
  const rows = spendByCategory(month);
  const top = rows.slice(0, 6);
  const rest = rows.slice(6).reduce((s, r) => s + r.amount, 0);
  const slices = top.map((r) => ({ label: r.category.name, value: r.amount, color: r.category.color }));
  if (rest) slices.push({ label: 'Everything else', value: rest, color: '#c9c2b3' });
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return `<section class="card span-5"><header class="card-head"><h2>Where it went</h2><a href="#/reports">Reports →</a></header>
    <div class="donut-wrap">${donut(slices, { centre: money(total, { whole: true }), caption: 'spent' })}
    <ul class="legend">${slices
      .map((s) => `<li><span class="swatch" style="background:${s.color}"></span>${esc(s.label)}<b>${percent(s.value / (total || 1))}</b></li>`)
      .join('')}</ul></div>
    <ul class="split-chips">${groupSplit(month)
      .map((g) => `<li class="split-chip"><span class="swatch split-${g.key}"></span>${g.label}<b>${money(g.amount, { whole: true })}</b><small>${percent(g.share)} of income</small></li>`)
      .join('')}</ul>
    ${((s) => (s.leftover ? `<p class="split-note">Savings &amp; debt counts transfers, debt payments and the ${money(s.leftover, { whole: true })} of income not spent yet.</p>` : ''))(groupSplit(month)[2])}</section>`;
}

function paceCard(month) {
  const b = budgetTotals(month);
  const cum = dailyCumulative(month);
  const spentSoFar = cum.filter((v) => v !== null).pop() || 0;
  const progress = monthProgress(month);
  const expected = b.budget * progress;
  const ahead = spentSoFar - expected;
  const now = currentMonth();
  const note = !b.budget
    ? 'Set budgets to draw the even-pace line to your plan.'
    : month < now
      ? `Month closed at ${money(spentSoFar, { whole: true })} against a ${money(b.budget, { whole: true })} plan.`
      : month > now
        ? `This month has not started. ${money(b.budget, { whole: true })} is planned${spentSoFar ? `, ${money(spentSoFar, { whole: true })} already entered` : ''}.`
        : ahead > 0
      ? `${money(ahead, { whole: true })} ahead of an even pace. Big bills early in the month often explain this.`
        : `${money(-ahead, { whole: true })} under an even pace. Nicely done.`;
  return `<section class="card span-7"><header class="card-head"><h2>Spending pace</h2><span class="muted">${esc(monthLabel(month))}</span></header>
    ${paceChart(cum, b.budget)}
    <p class="chart-key"><span class="key key-pace"></span>Spent so far <span class="key key-plan"></span>Even pace to plan</p>
    <p class="card-note">${note}</p></section>`;
}

function billsCard() {
  const all = upcomingBills(14);
  const due = all.slice(0, 5);
  const overdue = all.filter((d) => d.overdue);
  const soon = all.filter((d) => !d.overdue);
  const sum = (list) => list.reduce((s, d) => s + d.bill.amount, 0);
  const more = all.length - due.length;
  const summary = `${money(sum(soon))} due in the next two weeks${overdue.length ? `, plus ${money(sum(overdue))} overdue` : ''}.`
    + (more ? ` <a href="#/bills">${more} more on Bills →</a>` : '');
  return `<section class="card span-5"><header class="card-head"><h2>Bills due soon</h2><a href="#/bills">All bills →</a></header>
    ${due.length ? `<ul class="bill-mini">${due
      .map((d) => `<li class="${d.overdue ? 'overdue' : ''}"><span class="bill-date">${((p) => `<b>${esc(p.day)}</b><span>${esc(p.month)}</span>`)(dayMonth(d.date))}</span>
        <span class="bill-name">${esc(d.bill.name)}<small>${d.overdue ? 'Overdue' : d.inDays === 0 ? 'Due today' : `In ${d.inDays} day${d.inDays === 1 ? '' : 's'}`}${d.bill.autopay ? ' · autopay' : ''}</small></span>
        <b class="bill-amt">${money(d.bill.amount)}</b></li>`)
      .join('')}</ul><p class="card-note">${summary}</p>`
      : '<p class="empty">No unpaid bills in the next two weeks.</p>'}</section>`;
}

function flowCard(month) {
  const months = cashflow(month, 6);
  const avgNet = months.reduce((s, m) => s + m.net, 0) / months.length;
  return `<section class="card span-7"><header class="card-head"><h2>Cash flow, last 6 months</h2><a href="#/reports">Reports →</a></header>
    ${cashflowBars(months)}
    <p class="chart-key"><span class="key key-income"></span>Income <span class="key key-spent"></span>Spending <span class="key key-net"></span>Left over</p>
    <p class="card-note">On average ${money(avgNet, { whole: true })} a month is left after spending and savings transfers.</p></section>`;
}

function insightCard(month) {
  const notes = insights(month);
  return `<section class="card span-5 card-tint"><header class="card-head"><h2>What to do next</h2></header>
    <ul class="insights">${notes
      .map((n) => `<li class="tone-${n.tone}"><p>${esc(n.text)}</p><small>${esc(n.action)}</small></li>`)
      .join('') || '<li class="empty">Add a few transactions and budgets to see pointers here.</li>'}</ul></section>`;
}

function recentCard(month) {
  const list = state.transactions.filter((t) => t.date.startsWith(month)).slice(0, 6);
  return `<section class="card span-7"><header class="card-head"><h2>Recent transactions</h2><a href="#/transactions">All →</a></header>
    ${list.length ? `<ul class="tx-list compact">${list.map((t) => txRow(t, category(t.categoryId), { actions: false })).join('')}</ul>`
      : '<p class="empty">Nothing recorded this month yet.</p>'}</section>`;
}

function goalsCard() {
  return `<section class="card span-5"><header class="card-head"><h2>Savings goals</h2><a href="#/goals">All goals →</a></header>
    <ul class="goal-mini">${state.goals
      .slice(0, 3)
      .map((g) => `<li>${ring(g.target ? g.saved / g.target : 0, g.color, { size: 56, label: `${g.name} progress` })}
        <span><b>${esc(g.name)}</b><small>${money(g.saved, { whole: true })} of ${money(g.target, { whole: true })}</small></span></li>`)
      .join('') || '<li class="empty">No goals yet.</li>'}</ul></section>`;
}

export function render(root) {
  const month = view.month;
  root.innerHTML = `<p class="lede"><b>${esc(monthLabel(month))}</b> · ${esc(state.household)}</p>
    ${kpis(month)}
    <div class="grid">${budgetCard(month)}${whereCard(month)}${paceCard(month)}${billsCard()}${flowCard(month)}${insightCard(month)}${recentCard(month)}${goalsCard()}</div>`;
}
