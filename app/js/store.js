// The household's data and every change made to it. State lives in localStorage under one key, so the site works
// offline and keeps what a person enters; the first visit (or a reset) loads the sample household, whose generator
// is fetched by import() only then. Views read `state` and call the actions below; each action saves and tells
// subscribers to redraw.

import { currentMonth, daysInMonth, isCurrency, setCurrency, todayIso } from './format.js';

const KEY = 'tallyhouse.v1';
const listeners = new Set();

export let state = null;

const sampleData = () => import('./sample-data.js').then((m) => m.buildSampleData());

/** Load saved data, or the sample household on a first visit. main.js awaits this before drawing. */
export async function initStore() {
  state = readSaved() || (await sampleData());
  setCurrency(state.currency);
  try {
    localStorage.setItem(`${KEY}.probe`, '1');
    localStorage.removeItem(`${KEY}.probe`);
  } catch {
    storage.failed = true;
  }
}

/** Saving to localStorage failed (private mode, storage full or blocked); main.js shows a notice. */
export const storage = { failed: false, damaged: null };

/** Saved data that could not be read is copied here, untouched, so it is never lost. */
export const DAMAGED_KEY = `${KEY}.damaged`;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Check a saved or imported state object and fill in collections added in later versions. Returns the cleaned
 * state, or a reason it cannot be used.
 */
function checkShape(data) {
  if (!isObj(data) || data.version !== 1) return { error: 'That file is not a Tallyhouse backup.' };
  if (!Array.isArray(data.transactions) || !Array.isArray(data.categories)) return { error: 'The backup has no transactions or categories.' };
  for (const key of ['bills', 'goals', 'debts']) {
    if (data[key] !== undefined && !Array.isArray(data[key])) return { error: `The backup's ${key} list is damaged.` };
  }
  if (data.budgets !== undefined && !isObj(data.budgets)) return { error: "The backup's budgets are damaged." };
  if (data.currency !== undefined && !isCurrency(data.currency)) return { error: `Unknown currency “${String(data.currency).slice(0, 8)}”.` };
  const okTx = data.transactions.every((t) => isObj(t) && typeof t.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
    && (t.type === 'income' || t.type === 'expense') && Number.isFinite(t.amount));
  if (!okTx) return { error: 'Some transactions in the backup are damaged.' };
  if (!data.categories.every((c) => isObj(c) && typeof c.id === 'string' && typeof c.name === 'string')) return { error: 'Some categories in the backup are damaged.' };
  const num = (v) => Number.isFinite(v);
  const named = (x) => isObj(x) && typeof x.id === 'string' && typeof x.name === 'string';
  const itemChecks = {
    bills: (b) => named(b) && num(b.amount) && Number.isInteger(b.dueDay) && b.dueDay >= 1 && b.dueDay <= 31
      && (b.paid === undefined || (Array.isArray(b.paid) && b.paid.every((m) => typeof m === 'string'))),
    goals: (g) => named(g) && num(g.target) && num(g.saved) && /^\d{4}-\d{2}$/.test(g.due),
    debts: (d) => named(d) && num(d.balance) && num(d.apr) && num(d.minPayment),
  };
  for (const [key, ok] of Object.entries(itemChecks)) {
    if (data[key] && !data[key].every(ok)) return { error: `Some ${key} in the backup are damaged.` };
  }
  if (!Object.values(data.budgets || {}).every(num)) return { error: "The backup's budgets are damaged." };
  const clean = { household: 'My household', currency: 'USD', ...data, bills: data.bills || [], goals: data.goals || [], debts: data.debts || [], budgets: data.budgets || {} };
  for (const b of clean.bills) if (!b.paid) b.paid = [];
  sortTransactions(clean.transactions);
  return { state: clean };
}

/** The month every page is looking at ("YYYY-MM"); not saved, it starts at this month each visit. */
export const view = { month: currentMonth() };

function readSaved() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      let checked;
      try {
        checked = checkShape(JSON.parse(raw));
      } catch {
        checked = { error: 'The saved data is not valid JSON.' };
      }
      if (checked.state) return checked.state;
      // Never drop saved data silently: keep an untouched copy (the first one, if this happens twice) and tell the
      // page, which offers it as a download.
      if (!localStorage.getItem(DAMAGED_KEY)) localStorage.setItem(DAMAGED_KEY, raw);
      storage.damaged = checked.error;
    }
  } catch {
    /* storage blocked (private mode): fall back to the sample household */
  }
  return null;
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storage.failed = false;
  } catch {
    // Storage full or blocked: keep working in memory and let the page say so.
    storage.failed = true;
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function commit() {
  save();
  for (const fn of listeners) fn();
}

/** Newest first; same-day entries keep their order (Array.prototype.sort is stable). */
function sortTransactions(list) {
  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function newId(prefix) {
  state.nextId = (state.nextId || 1000) + 1;
  return `${prefix}${state.nextId}`;
}

export function setMonth(key) {
  view.month = key;
  for (const fn of listeners) fn();
}

export function category(id) {
  return state.categories.find((c) => c.id === id) || { id, name: 'Uncategorised', kind: 'expense', color: '#999' };
}

export function expenseCategories() {
  return state.categories.filter((c) => c.kind === 'expense');
}

export function incomeCategories() {
  return state.categories.filter((c) => c.kind === 'income');
}

// Transactions ------------------------------------------------------------------------------------------------

export function saveTransaction(tx) {
  if (tx.id) {
    const i = state.transactions.findIndex((t) => t.id === tx.id);
    if (i !== -1) state.transactions[i] = { ...state.transactions[i], ...tx };
  } else {
    state.transactions.unshift({ ...tx, id: newId('t') });
  }
  sortTransactions(state.transactions);
  commit();
}

export function deleteTransaction(id) {
  const tx = state.transactions.find((t) => t.id === id);
  state.transactions = state.transactions.filter((t) => t.id !== id);
  // A bill payment that is deleted leaves the bill unpaid for that month again.
  const [kind, billId, month] = String(tx?.source || '').split(':');
  if (kind === 'bill') {
    const bill = state.bills.find((b) => b.id === billId);
    if (bill) bill.paid = bill.paid.filter((m) => m !== month);
  }
  commit();
}

// Budgets & categories -----------------------------------------------------------------------------------------

export function setBudget(categoryId, cents) {
  if (cents > 0) state.budgets[categoryId] = cents;
  else delete state.budgets[categoryId];
  commit();
}

export function replaceBudgets(map) {
  state.budgets = { ...map };
  commit();
}

export function addCategory({ name, kind, group, color }) {
  const id = newId('c');
  state.categories.push({ id, name, kind, group: kind === 'expense' ? group : undefined, color });
  commit();
  return id;
}

export function updateCategory(id, fields) {
  const c = state.categories.find((x) => x.id === id);
  if (c) Object.assign(c, fields);
  commit();
}

/** Delete a category; its transactions move to `moveTo` so no history is lost. */
export function deleteCategory(id, moveTo) {
  state.categories = state.categories.filter((c) => c.id !== id);
  for (const t of state.transactions) if (t.categoryId === id) t.categoryId = moveTo;
  for (const b of state.bills) if (b.categoryId === id) b.categoryId = moveTo;
  delete state.budgets[id];
  commit();
}

// Bills -------------------------------------------------------------------------------------------------------

export function saveBill(bill) {
  if (bill.id) {
    const b = state.bills.find((x) => x.id === bill.id);
    if (b) Object.assign(b, bill);
  } else {
    state.bills.push({ ...bill, id: newId('b'), paid: [] });
  }
  commit();
}

export function deleteBill(id) {
  state.bills = state.bills.filter((b) => b.id !== id);
  commit();
}

/** Mark a bill paid for a month and record the payment as an expense, or undo both. */
export function toggleBillPaid(id, month) {
  const bill = state.bills.find((b) => b.id === id);
  if (!bill) return;
  const marker = `bill:${bill.id}:${month}`;
  if (bill.paid.includes(month)) {
    bill.paid = bill.paid.filter((m) => m !== month);
    state.transactions = state.transactions.filter((t) => t.source !== marker);
  } else {
    bill.paid.push(month);
    const today = todayIso();
    const due = `${month}-${String(Math.min(Math.max(1, Math.trunc(bill.dueDay) || 1), daysInMonth(month))).padStart(2, '0')}`;
    state.transactions.unshift({
      id: newId('t'),
      date: today.startsWith(month) ? today : due,
      type: 'expense',
      categoryId: bill.categoryId,
      amount: bill.amount,
      payee: bill.name,
      note: 'Bill payment',
      source: marker,
    });
    sortTransactions(state.transactions);
  }
  commit();
}

// Goals -------------------------------------------------------------------------------------------------------

export function saveGoal(goal) {
  if (goal.id) {
    const g = state.goals.find((x) => x.id === goal.id);
    if (g) Object.assign(g, goal);
  } else {
    state.goals.push({ ...goal, id: newId('g') });
  }
  commit();
}

export function deleteGoal(id) {
  state.goals = state.goals.filter((g) => g.id !== id);
  commit();
}

/** Put money toward a goal; it is logged as a savings transfer so the budget sees it too. */
export function contributeToGoal(id, cents) {
  const goal = state.goals.find((g) => g.id === id);
  if (!goal || !cents) return;
  goal.saved = Math.max(0, goal.saved + cents);
  if (cents > 0) {
    state.transactions.unshift({
      id: newId('t'),
      date: todayIso(),
      type: 'expense',
      categoryId: state.categories.some((c) => c.id === 'savings') ? 'savings' : expenseCategories()[0]?.id,
      amount: cents,
      payee: `Transfer to ${goal.name}`,
      note: 'Goal contribution',
    });
    sortTransactions(state.transactions);
  }
  commit();
}

// Debts -------------------------------------------------------------------------------------------------------

export function saveDebt(debt) {
  if (debt.id) {
    const d = state.debts.find((x) => x.id === debt.id);
    if (d) Object.assign(d, debt);
  } else {
    state.debts.push({ ...debt, id: newId('d') });
  }
  commit();
}

export function deleteDebt(id) {
  state.debts = state.debts.filter((d) => d.id !== id);
  commit();
}

/** Record a payment: the balance goes down and the payment is logged under Debt payments. */
export function payDebt(id, cents) {
  const debt = state.debts.find((d) => d.id === id);
  if (!debt || !(cents > 0)) return 0;
  // Never log more than was owed.
  const applied = Math.min(cents, debt.balance);
  if (!applied) return 0;
  debt.balance -= applied;
  state.transactions.unshift({
    id: newId('t'),
    date: todayIso(),
    type: 'expense',
    categoryId: state.categories.some((c) => c.id === 'debt') ? 'debt' : expenseCategories()[0]?.id,
    amount: applied,
    payee: debt.name,
    note: 'Debt payment',
  });
  sortTransactions(state.transactions);
  commit();
  return applied;
}

// Settings ----------------------------------------------------------------------------------------------------

export function updateSettings({ household, currency }) {
  if (household !== undefined) state.household = household;
  if (currency && setCurrency(currency)) state.currency = currency;
  commit();
}

export async function resetToSample() {
  state = await sampleData();
  setCurrency(state.currency);
  commit();
}

export async function startEmpty() {
  const sample = await sampleData();
  const currency = state?.currency || sample.currency;
  state = { ...sample, household: 'My household', currency, transactions: [], bills: [], goals: [], debts: [], budgets: {} };
  setCurrency(currency);
  commit();
}

/** Replace everything with a backup. A damaged file throws with a reason and leaves the current data untouched. */
export function importData(data) {
  const checked = checkShape(data);
  if (checked.error) throw new Error(checked.error);
  state = checked.state;
  setCurrency(state.currency);
  commit();
}
