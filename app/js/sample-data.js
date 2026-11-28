// The sample household the site opens with: the Marlowe-Adeyemi family (two earners, one child, a dog), twelve
// months of income and spending ending today, a monthly budget plan, recurring bills and savings goals. Dates are
// generated relative to the current month so the figures always look current; a seeded random generator keeps them
// the same on every load.

import { addMonths, currentMonth, daysInMonth, todayIso } from './format.js';

export const CATEGORIES = [
  { id: 'salary', name: 'Salary', kind: 'income', color: '#2f6b4f' },
  { id: 'side', name: 'Side income', kind: 'income', color: '#5c9a6f' },
  { id: 'other-in', name: 'Refunds & gifts', kind: 'income', color: '#93bf8f' },
  { id: 'housing', name: 'Rent & housing', kind: 'expense', group: 'needs', color: '#1f4e5f' },
  { id: 'groceries', name: 'Groceries', kind: 'expense', group: 'needs', color: '#d9822b' },
  { id: 'utilities', name: 'Utilities', kind: 'expense', group: 'needs', color: '#3d8fa6' },
  { id: 'phone', name: 'Phone & internet', kind: 'expense', group: 'needs', color: '#6a7fb5' },
  { id: 'transport', name: 'Transport', kind: 'expense', group: 'needs', color: '#8c5e9e' },
  { id: 'childcare', name: 'Childcare & school', kind: 'expense', group: 'needs', color: '#c0577a' },
  { id: 'insurance', name: 'Insurance', kind: 'expense', group: 'needs', color: '#4b6b7a' },
  { id: 'health', name: 'Health', kind: 'expense', group: 'needs', color: '#2a9d8f' },
  { id: 'dining', name: 'Eating out', kind: 'expense', group: 'wants', color: '#e76f51' },
  { id: 'fun', name: 'Fun & subscriptions', kind: 'expense', group: 'wants', color: '#e9b44c' },
  { id: 'household', name: 'Home & supplies', kind: 'expense', group: 'wants', color: '#9c7a54' },
  { id: 'clothing', name: 'Clothing', kind: 'expense', group: 'wants', color: '#b56576' },
  { id: 'pets', name: 'Pet care', kind: 'expense', group: 'wants', color: '#7d8c3c' },
  { id: 'gifts', name: 'Gifts & giving', kind: 'expense', group: 'wants', color: '#d4a5a5' },
  { id: 'debt', name: 'Debt payments', kind: 'expense', group: 'savings', color: '#6d4c7d' },
  { id: 'savings', name: 'Savings transfers', kind: 'expense', group: 'savings', color: '#355e3b' },
];

// Monthly plan, in cents.
const BUDGETS = {
  housing: 185000, groceries: 82000, utilities: 22000, phone: 11500, transport: 28000, childcare: 64000,
  insurance: 18500, health: 9000, dining: 22000, fun: 9000, household: 10000, clothing: 9000, pets: 8000,
  gifts: 6000, debt: 36500, savings: 90000,
};

const BILLS = [
  { name: 'Rent — Linden Court', amount: 185000, dueDay: 1, categoryId: 'housing', autopay: true },
  { name: 'Little Acorns daycare', amount: 64000, dueDay: 3, categoryId: 'childcare', autopay: false },
  { name: 'City water & power', amount: 13800, dueDay: 12, categoryId: 'utilities', autopay: true },
  { name: 'Gas heating', amount: 6400, dueDay: 15, categoryId: 'utilities', autopay: true },
  { name: 'Fibre broadband', amount: 5500, dueDay: 18, categoryId: 'phone', autopay: true },
  { name: 'Two mobile plans', amount: 6000, dueDay: 22, categoryId: 'phone', autopay: true },
  { name: 'Car & renters insurance', amount: 18500, dueDay: 25, categoryId: 'insurance', autopay: false },
  { name: 'Streaming bundle', amount: 2299, dueDay: 9, categoryId: 'fun', autopay: true },
  { name: 'Transit passes', amount: 9600, dueDay: 28, categoryId: 'transport', autopay: false },
];

// Balances as of today, APR in percent, minimum monthly payment in cents.
const DEBTS = [
  // A mix where the order matters: the smallest balance (an interest-free dental plan) is not the costliest debt (the
  // card), so avalanche and snowball give different plans.
  { name: 'Visa credit card', balance: 345000, apr: 22.9, minPayment: 9000, color: '#c0392b' },
  { name: 'Dental payment plan', balance: 76000, apr: 0, minPayment: 9500, color: '#3d8fa6' },
  { name: 'Student loan (Ada)', balance: 1480000, apr: 4.5, minPayment: 16500, color: '#6d4c7d' },
];

const GOALS = [
  { name: 'Emergency fund', target: 1200000, saved: 735000, monthsAhead: 14, color: '#2f6b4f' },
  { name: 'Summer trip to Lisbon', target: 380000, saved: 162000, monthsAhead: 8, color: '#d9822b' },
  { name: 'New-to-us car', target: 900000, saved: 210000, monthsAhead: 26, color: '#3d8fa6' },
  { name: 'Holiday gifts', target: 60000, saved: 44000, monthsAhead: 1, color: '#c0577a' },
];

// Day-to-day spending: [category, payees, times per month, low, high] (cents).
const VARIABLE = [
  ['groceries', ['Greenleaf Market', 'Corner Co-op', 'Harvest Foods', 'Farmers market'], 9, 3800, 12500],
  ['transport', ['Shell station', 'Metro top-up', 'Parking garage'], 4, 1500, 5200],
  ['dining', ['Noodle Bar 88', 'Pizzeria Tondo', 'Bean & Bloom café', 'Taco Lucha'], 6, 1400, 6200],
  ['fun', ['Cinema Paradiso', 'Bookshop on Elm', 'Music app'], 2, 1100, 3600],
  ['household', ['HomeBase', 'Hardware Hut', 'Pharmacy (cleaning)'], 2, 1800, 5800],
  ['clothing', ['Thread & Co', 'Kids Outlet'], 1, 2500, 9800],
  ['pets', ['Pawsome Supplies', 'Riverside Vet'], 1, 3500, 8800],
  ['health', ['Pharmacy', 'Dental co-pay'], 1, 1800, 8500],
  ['gifts', ['Birthday gift', 'Charity donation'], 1, 2000, 6000],
];

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');

export function buildSampleData() {
  const rand = seeded(20261127);
  const between = (lo, hi) => Math.round((lo + rand() * (hi - lo)) / 10) * 10;
  const today = todayIso();
  const thisMonth = currentMonth();
  const transactions = [];
  let n = 0;
  const add = (date, type, categoryId, amount, payee, note = '', source = undefined) => {
    if (date > today) return;
    transactions.push({ id: `t${++n}`, date, type, categoryId, amount, payee, note, ...(source ? { source } : {}) });
  };

  const bills = BILLS.map((b, i) => ({ id: `b${i + 1}`, ...b, paid: [] }));

  for (let back = 11; back >= 0; back -= 1) {
    const key = addMonths(thisMonth, -back);
    const days = daysInMonth(key);
    const day = (d) => `${key}-${pad(Math.min(d, days))}`;
    const winter = ['12', '01', '02'].includes(key.slice(5));
    const december = key.endsWith('-12');

    add(day(1), 'income', 'salary', 420000, 'Northwind Logistics — Sam', 'Monthly take-home pay');
    add(day(15), 'income', 'salary', 145000, 'Riverside Library — Ada', 'Semi-monthly pay');
    add(day(30), 'income', 'salary', 145000, 'Riverside Library — Ada', 'Semi-monthly pay');
    if (rand() < 0.6) add(day(8 + Math.floor(rand() * 12)), 'income', 'side', between(18000, 42000), 'Weekend tutoring');
    if (rand() < 0.25) add(day(20), 'income', 'other-in', between(2500, 9000), 'Store refund');

    for (const bill of bills) {
      let amount = bill.amount;
      if (bill.categoryId === 'utilities') amount = Math.round(amount * (winter ? 1.35 : 0.9 + rand() * 0.2));
      // The source marker ties the payment to its bill, so un-ticking the bill on Bills removes it.
      add(day(bill.dueDay), 'expense', bill.categoryId, amount, bill.name, bill.autopay ? 'Autopay' : 'Bill payment', `bill:${bill.id}:${key}`);
      if (`${key}-${pad(Math.min(bill.dueDay, days))}` <= today) bill.paid.push(key);
    }

    for (const [categoryId, payees, times, lo, hi] of VARIABLE) {
      const count = Math.max(0, times + Math.floor(rand() * 3) - 1);
      for (let i = 0; i < count; i += 1) {
        const scale = december && (categoryId === 'gifts' || categoryId === 'dining') ? 2.2 : 1;
        add(day(1 + Math.floor(rand() * days)), 'expense', categoryId, Math.round(between(lo, hi) * scale),
          payees[Math.floor(rand() * payees.length)]);
      }
    }
    add(day(2), 'expense', 'savings', 60000, 'Transfer to Emergency fund', 'Pay yourself first');
    add(day(6), 'expense', 'debt', 16500, 'Student loan (Ada)', 'Minimum payment');
    add(day(12), 'expense', 'debt', 9500, 'Dental payment plan', 'Monthly instalment');
    add(day(19), 'expense', 'debt', 10500, 'Visa credit card', 'Minimum plus a little');
    add(day(16), 'expense', 'savings', 25000, 'Transfer to Lisbon trip');
  }

  transactions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : Number(b.id.slice(1)) - Number(a.id.slice(1))));

  const goals = GOALS.map((g, i) => ({
    id: `g${i + 1}`,
    name: g.name,
    target: g.target,
    saved: g.saved,
    due: addMonths(thisMonth, g.monthsAhead),
    color: g.color,
  }));

  return {
    version: 1,
    household: 'The Marlowe-Adeyemis',
    currency: 'USD',
    categories: CATEGORIES.map((c) => ({ ...c })),
    budgets: { ...BUDGETS },
    transactions,
    bills,
    goals,
    debts: DEBTS.map((d, i) => ({ id: `d${i + 1}`, ...d })),
    nextId: n + 100,
  };
}
