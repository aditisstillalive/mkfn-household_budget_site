// The household's numbers, worked out from the store: month totals, spending by category, budget against actual,
// cash flow over months, the needs/wants/savings split, upcoming bills and plain-language pointers. Pure functions
// of `state`, so every page shows the same figures.

import { state, category, expenseCategories } from './store.js';
import { addMonths, currentMonth, daysInMonth, money, percent, todayIso } from './format.js';

export function txInMonth(month) {
  return state.transactions.filter((t) => t.date.startsWith(month));
}

/** Totals for a month; with `uptoDay`, only the first that many days (for like-for-like comparisons). */
export function monthTotals(month, uptoDay = 31) {
  let income = 0;
  let spent = 0;
  let saved = 0;
  for (const t of txInMonth(month)) {
    if (Number(t.date.slice(8, 10)) > uptoDay) continue;
    if (t.type === 'income') income += t.amount;
    else {
      spent += t.amount;
      if (category(t.categoryId).group === 'savings') saved += t.amount;
    }
  }
  const net = income - spent;
  // Savings rate counts money moved to savings plus whatever was left unspent.
  const savingsRate = income > 0 ? (saved + Math.max(0, net)) / income : NaN;
  return { income, spent, saved, net, savingsRate, consumption: spent - saved };
}

/** Spending per expense category for a month, largest first. */
export function spendByCategory(month) {
  const sums = new Map();
  for (const t of txInMonth(month)) {
    if (t.type !== 'expense') continue;
    sums.set(t.categoryId, (sums.get(t.categoryId) || 0) + t.amount);
  }
  return [...sums.entries()]
    .map(([id, amount]) => ({ category: category(id), amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function incomeBySource(month) {
  const sums = new Map();
  for (const t of txInMonth(month)) {
    if (t.type !== 'income') continue;
    sums.set(t.categoryId, (sums.get(t.categoryId) || 0) + t.amount);
  }
  return [...sums.entries()].map(([id, amount]) => ({ category: category(id), amount })).sort((a, b) => b.amount - a.amount);
}

/** How far through the month we are: 1 for past months, 0 for future ones. */
export function monthProgress(month) {
  const now = currentMonth();
  if (month < now) return 1;
  if (month > now) return 0;
  return new Date().getDate() / daysInMonth(month);
}

/**
 * One row per expense category that has a budget or spending this month. Spending filed under a category that no
 * longer exists (or an income category) gets its own row, so the totals always match the month's spending.
 */
export function budgetRows(month) {
  const spent = new Map(spendByCategory(month).map((r) => [r.category.id, r.amount]));
  const progress = monthProgress(month);
  const listed = expenseCategories();
  const known = new Set(listed.map((c) => c.id));
  const extra = [...spent.keys()].filter((id) => !known.has(id)).map((id) => ({ ...category(id), kind: 'expense' }));
  return [...listed, ...extra]
    .map((c) => {
      const budget = state.budgets[c.id] || 0;
      const actual = spent.get(c.id) || 0;
      const used = budget ? actual / budget : actual ? Infinity : 0;
      let status = 'ok';
      if (budget && actual > budget) status = 'over';
      else if (!budget && actual) status = 'unplanned';
      else if (budget && progress < 1 && used > progress + 0.12 && used > 0.5) status = 'fast';
      return { category: c, budget, actual, remaining: budget - actual, used, status };
    })
    .filter((r) => r.budget || r.actual);
}

export function budgetTotals(month) {
  const rows = budgetRows(month);
  const budget = rows.reduce((s, r) => s + r.budget, 0);
  const actual = rows.reduce((s, r) => s + r.actual, 0);
  return { budget, actual, remaining: budget - actual, used: budget ? actual / budget : 0 };
}

/** Income, spending and net for the `count` months ending at `month`. */
export function cashflow(month, count = 6) {
  const out = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const key = addMonths(month, -i);
    out.push({ month: key, ...monthTotals(key) });
  }
  return out;
}

/**
 * Cumulative spending by day of month, for the pace chart. The line runs to today in the current month, or further
 * if spending is already entered for later days, so it always ends on the same total as the month's KPIs.
 */
export function dailyCumulative(month) {
  const days = daysInMonth(month);
  const perDay = new Array(days).fill(0);
  let latest = 0;
  for (const t of txInMonth(month)) {
    if (t.type !== 'expense') continue;
    const day = Math.min(days, Math.max(1, Number(t.date.slice(8, 10)) || 1));
    perDay[day - 1] += t.amount;
    latest = Math.max(latest, day);
  }
  const elapsed = month === currentMonth() ? new Date().getDate() : month < currentMonth() ? days : 0;
  const lastDay = Math.max(elapsed, latest);
  let run = 0;
  return perDay.map((v, i) => {
    run += v;
    return i < lastDay ? run : null;
  });
}

/** Needs / wants / savings split of spending, against the 50/30/20 guideline. */
export function groupSplit(month) {
  const { income } = monthTotals(month);
  const groups = { needs: 0, wants: 0, savings: 0 };
  for (const r of spendByCategory(month)) {
    const g = r.category.group || 'wants';
    groups[g] = (groups[g] || 0) + r.amount;
  }
  const leftover = Math.max(0, income - groups.needs - groups.wants - groups.savings);
  return [
    { key: 'needs', label: 'Needs', amount: groups.needs, share: income ? groups.needs / income : 0, guide: 0.5 },
    { key: 'wants', label: 'Wants', amount: groups.wants, share: income ? groups.wants / income : 0, guide: 0.3 },
    {
      key: 'savings',
      label: 'Savings & debt',
      amount: groups.savings + leftover,
      share: income ? (groups.savings + leftover) / income : 0,
      guide: 0.2,
      leftover,
    },
  ];
}

/** Bills due in the next `days` days from today that are not yet paid, soonest first. */
export function upcomingBills(days = 14) {
  const today = todayIso();
  const start = new Date();
  const out = [];
  for (let i = 0; i <= days; i += 1) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    for (const b of state.bills) {
      const dueDay = Math.min(b.dueDay, daysInMonth(month));
      if (dueDay !== d.getDate() || b.paid.includes(month)) continue;
      out.push({ bill: b, month, date: `${month}-${String(dueDay).padStart(2, '0')}`, inDays: i });
    }
  }
  // Overdue: due earlier this month and still unpaid.
  const month = currentMonth();
  for (const b of state.bills) {
    const due = `${month}-${String(Math.min(b.dueDay, daysInMonth(month))).padStart(2, '0')}`;
    if (due < today && !b.paid.includes(month)) out.unshift({ bill: b, month, date: due, inDays: -1, overdue: true });
  }
  return out;
}

export function billsForMonth(month) {
  return [...state.bills]
    .sort((a, b) => a.dueDay - b.dueDay)
    .map((b) => {
      const day = Math.min(b.dueDay, daysInMonth(month));
      const date = `${month}-${String(day).padStart(2, '0')}`;
      const paid = b.paid.includes(month);
      return { bill: b, date, paid, overdue: !paid && date < todayIso() };
    });
}

/** Average monthly spend per category over the `count` full months before `month`. */
export function categoryAverages(month, count = 3) {
  const sums = new Map();
  for (let i = 1; i <= count; i += 1) {
    for (const r of spendByCategory(addMonths(month, -i))) sums.set(r.category.id, (sums.get(r.category.id) || 0) + r.amount);
  }
  return new Map([...sums].map(([id, v]) => [id, Math.round(v / count)]));
}

/** Monthly totals of one category across `count` months ending at `month`. */
export function categoryTrend(categoryId, month, count = 12) {
  const out = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const key = addMonths(month, -i);
    const amount = txInMonth(key).filter((t) => t.categoryId === categoryId).reduce((s, t) => s + t.amount, 0);
    out.push({ month: key, amount });
  }
  return out;
}

/** Short, specific pointers for the month: where the money is going and what to do about it. */
export function insights(month) {
  const notes = [];
  const rows = budgetRows(month);
  const totals = budgetTotals(month);
  const progress = monthProgress(month);
  const mt = monthTotals(month);

  const over = rows.filter((r) => r.status === 'over').sort((a, b) => a.remaining - b.remaining);
  for (const r of over.slice(0, 2)) {
    notes.push({
      tone: 'warn',
      text: `${r.category.name} is ${money(-r.remaining, { whole: true })} over its ${money(r.budget, { whole: true })} budget.`,
      action: 'Move money from a category with room, or raise the limit on Budgets.',
    });
  }
  const fast = rows.filter((r) => r.status === 'fast');
  if (fast.length) {
    const r = fast[0];
    notes.push({
      tone: 'info',
      text: `${r.category.name} has used ${percent(r.used)} of its budget with ${percent(1 - progress)} of the month to go.`,
      action: `About ${money(Math.max(0, r.remaining) / Math.max(1, Math.round((1 - progress) * daysInMonth(month))), { whole: true })} a day keeps it on plan.`,
    });
  }
  if (progress > 0 && progress < 1 && totals.budget) {
    const daysLeft = Math.max(1, daysInMonth(month) - new Date().getDate());
    notes.push({
      tone: totals.remaining >= 0 ? 'good' : 'warn',
      text: totals.remaining >= 0
        ? `${money(totals.remaining, { whole: true })} of this month's plan is left: about ${money(totals.remaining / daysLeft, { whole: true })} a day for ${daysLeft} days.`
        : `Spending is ${money(-totals.remaining, { whole: true })} past the whole month's plan.`,
      action: totals.remaining >= 0 ? 'Bills still due are listed on Bills.' : 'Review the largest categories below.',
    });
  }
  if (Number.isFinite(mt.savingsRate)) {
    notes.push({
      tone: mt.savingsRate >= 0.2 ? 'good' : 'info',
      text: `You are keeping ${percent(mt.savingsRate)} of income this month${mt.savingsRate >= 0.2 ? ', at or above the 20% guideline.' : '; 20% is a common target.'}`,
      action: mt.savingsRate >= 0.2 ? 'Point the surplus at a goal so it does not drift.' : 'Small, automatic transfers on payday add up fastest.',
    });
  }
  return notes.slice(0, 4);
}
