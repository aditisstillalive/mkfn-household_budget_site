// Reports: the longer view. Cash flow and savings rate over 6 or 12 months, every category's average and trend
// against its budget, one category's history in detail, and where income came from.

import { state, view, category, expenseCategories } from '../store.js';
import { cashflow, categoryTrend, incomeBySource } from '../calc.js';
import { cashflowBars, trendLine } from '../charts.js';
import { addMonths, esc, money, monthLabel, percent } from '../format.js';

const opts = { span: 12, focus: 'groceries' };

function spark(points, color) {
  const max = Math.max(...points.map((p) => p.amount), 1);
  const w = 96;
  const h = 26;
  const pts = points.map((p, i) => `${((i / (points.length - 1)) * w).toFixed(1)},${(h - 2 - (p.amount / max) * (h - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2"/></svg>`;
}

export function render(root) {
  const month = view.month;
  const months = cashflow(month, opts.span);
  const income = months.reduce((s, m) => s + m.income, 0);
  const spent = months.reduce((s, m) => s + m.spent, 0);
  const saved = months.reduce((s, m) => s + m.saved, 0);
  const rate = income ? (saved + Math.max(0, income - spent)) / income : NaN;
  const best = [...months].sort((a, b) => b.net - a.net)[0];
  if (!state.categories.some((c) => c.id === opts.focus)) opts.focus = expenseCategories()[0]?.id;

  // Every expense category, plus any category id still on spending in the period that no longer exists.
  const listed = expenseCategories();
  const first = addMonths(month, 1 - opts.span);
  const orphanIds = new Set(state.transactions
    .filter((t) => t.type === 'expense' && t.date.slice(0, 7) >= first && t.date.slice(0, 7) <= month && !listed.some((c) => c.id === t.categoryId))
    .map((t) => t.categoryId));
  const catRows = [...listed, ...[...orphanIds].map((id) => category(id))]
    .map((c) => {
      const trend = categoryTrend(c.id, month, opts.span);
      const total = trend.reduce((s, p) => s + p.amount, 0);
      const avg = total / opts.span;
      const budget = state.budgets[c.id] || 0;
      return { c, trend, total, avg, budget };
    })
    .filter((r) => r.total)
    .sort((a, b) => b.total - a.total);

  const focusTrend = categoryTrend(opts.focus, month, opts.span);
  const focusCat = category(opts.focus);
  const sources = incomeBySource(month);
  const rateLine = months.map((m) => ({ month: m.month, amount: Math.round((Number.isFinite(m.savingsRate) ? m.savingsRate : 0) * 10000) }));

  root.innerHTML = `<div class="toolbar"><div class="seg seg-inline" role="radiogroup" aria-label="Period">
      ${[6, 12].map((n) => `<label><input type="radio" name="span" value="${n}"${opts.span === n ? ' checked' : ''}><span>${n} months</span></label>`).join('')}</div>
      <p class="muted toolbar-text">Ending ${esc(monthLabel(month))}</p></div>
    <div class="kpis">
      <article class="kpi kpi-income"><h3>Income</h3><p class="kpi-figure">${money(income, { whole: true })}</p><span class="delta">${money(income / opts.span, { whole: true })} a month</span></article>
      <article class="kpi kpi-spent"><h3>Spending</h3><p class="kpi-figure">${money(spent, { whole: true })}</p><span class="delta">${money(spent / opts.span, { whole: true })} a month</span></article>
      <article class="kpi kpi-save"><h3>Kept</h3><p class="kpi-figure">${percent(rate)}</p><span class="delta">${money(saved, { whole: true })} moved to savings</span></article>
      <article class="kpi kpi-left"><h3>Best month</h3><p class="kpi-figure">${esc(monthLabel(best.month, 'short'))}</p><span class="delta">${money(best.net, { whole: true, sign: true })} left over</span></article>
    </div>
    <div class="grid">
      <section class="card span-7"><header class="card-head"><h2>Income vs spending</h2></header>${cashflowBars(months)}
        <p class="chart-key"><span class="key key-income"></span>Income <span class="key key-spent"></span>Spending <span class="key key-net"></span>Left over</p></section>
      <section class="card span-5"><header class="card-head"><h2>Share of income kept</h2></header>
        ${trendLine(rateLine, { width: 380, height: 210, reference: 2000, color: 'var(--good)', axis: (v) => `${Math.round(v / 100)}%`, label: (v) => `${(v / 100).toFixed(0)}%` })}
        <p class="card-note">Dashed line: the 20% savings guideline. Months above it built your cushion.</p></section>
      <section class="card span-7"><header class="card-head"><h2>Category history</h2>
        <select name="focus" aria-label="Category to chart">${expenseCategories().map((c) => `<option value="${c.id}"${c.id === opts.focus ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></header>
        ${trendLine(focusTrend, { reference: state.budgets[opts.focus] || 0, color: focusCat.color })}
        <p class="card-note">${esc(focusCat.name)}: ${money(focusTrend.reduce((s, p) => s + p.amount, 0) / opts.span, { whole: true })} a month on average${state.budgets[opts.focus] ? ` against a ${money(state.budgets[opts.focus], { whole: true })} budget (dashed)` : ''}.</p></section>
      <section class="card span-5"><header class="card-head"><h2>Income this month</h2><span class="muted">${esc(monthLabel(month, 'short'))}</span></header>
        <ul class="source-list">${sources.map((s) => `<li><span class="swatch" style="background:${s.category.color}"></span>${esc(s.category.name)}<b>${money(s.amount)}</b></li>`).join('') || '<li class="empty">No income recorded.</li>'}</ul></section>
    </div>
    <section class="card table-card"><header class="card-head"><h2>Every category, ${opts.span} months</h2></header><div class="table-scroll"><table class="report-table">
      <thead><tr><th scope="col">Category</th><th scope="col" class="num">Total</th><th scope="col" class="num">Avg / month</th><th scope="col" class="num">Budget</th><th scope="col">Trend</th><th scope="col" class="num">Share</th></tr></thead>
      <tbody>${catRows
        .map((r) => `<tr><th scope="row"><span class="swatch" style="background:${r.c.color}"></span>${listed.includes(r.c) ? `<button type="button" class="linkish" data-focus="${r.c.id}">${esc(r.c.name)}</button>` : esc(r.c.name)}</th>
          <td class="num">${money(r.total, { whole: true })}</td><td class="num">${money(r.avg, { whole: true })}</td>
          <td class="num ${r.budget && r.avg > r.budget ? 'neg' : ''}">${r.budget ? money(r.budget, { whole: true }) : '—'}</td>
          <td>${spark(r.trend, r.c.color)}</td><td class="num">${percent(r.total / (spent || 1))}</td></tr>`)
        .join('') || `<tr><td colspan="6" class="empty">No spending recorded in these ${opts.span} months. Add transactions and each category's totals and trend appear here.</td></tr>`}</tbody></table></div></section>`;

  root.querySelectorAll('[name=span]').forEach((r) => r.addEventListener('change', () => {
    opts.span = Number(r.value);
    render(root);
  }));
  root.querySelector('[name=focus]').addEventListener('change', (e) => {
    opts.focus = e.target.value;
    render(root);
  });
  root.querySelectorAll('[data-focus]').forEach((b) => b.addEventListener('click', () => {
    opts.focus = b.dataset.focus;
    render(root);
    root.querySelector('[name=focus]').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
}
