// Tallyhouse: the page shell and hash router. Each page is its own module under views/, fetched by import() the
// first time it is opened, so the first load carries only the shell, the store and the shared helpers.
//
//   #/              Overview      #/budgets   Budgets     #/goals     Savings goals   #/settings  Settings
//   #/transactions  Transactions  #/bills     Bills       #/reports   Reports         #/debts     Debts
//
// A route may carry filters after "?", e.g. #/transactions?cat=groceries. window.__shotReady turns true once a
// page is drawn, so a screenshot script knows when to capture.

import { addMonths, currentMonth, monthLabel } from './format.js';
import { initStore, state, storage, subscribe, setMonth, view } from './store.js';

const ROUTES = {
  '': { title: 'Overview', monthly: true, load: () => import('./views/overview.js') },
  transactions: { title: 'Transactions', monthly: true, load: () => import('./views/transactions.js') },
  budgets: { title: 'Budgets', monthly: true, load: () => import('./views/budgets.js') },
  bills: { title: 'Bills', monthly: true, load: () => import('./views/bills.js') },
  goals: { title: 'Savings goals', monthly: false, load: () => import('./views/goals.js') },
  debts: { title: 'Debts', monthly: false, load: () => import('./views/debts.js') },
  reports: { title: 'Reports', monthly: true, load: () => import('./views/reports.js') },
  settings: { title: 'Settings', monthly: false, load: () => import('./views/settings.js') },
};

const root = document.getElementById('view');
const heading = document.getElementById('page-title');
const monthBar = document.getElementById('month-bar');
const monthText = document.getElementById('month-label');
const householdName = document.getElementById('household-name');
let current = null;
let renderToken = 0;

// Shown while the browser refuses to save (private mode, storage full or blocked).
const storageNote = document.createElement('p');
storageNote.className = 'storage-note';
storageNote.setAttribute('role', 'status');
storageNote.hidden = true;
storageNote.textContent = 'This browser is not letting Tallyhouse save, so changes last only until this tab closes. '
  + 'Download a backup from Settings to keep them.';
root.before(storageNote);

// Planning ahead is allowed up to a year out.
const lastMonth = () => addMonths(currentMonth(), 12);

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  return { name: path.split('/')[0], params: new URLSearchParams(query) };
}

async function route() {
  window.__shotReady = false;
  const token = ++renderToken;
  const { name, params } = parseHash();
  const entry = ROUTES[name] ?? ROUTES[''];
  const key = ROUTES[name] ? name : '';
  const module = await entry.load();
  if (token !== renderToken) return;
  current = { module, params, key, entry };
  document.title = `${entry.title} · Tallyhouse`;
  heading.textContent = entry.title;
  for (const link of document.querySelectorAll('[data-nav]')) {
    const on = link.dataset.nav === key;
    link.classList.toggle('active', on);
    if (on) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  draw();
  window.scrollTo(0, 0);
  root.focus({ preventScroll: true });
}

function draw() {
  if (!current) return;
  monthBar.hidden = !current.entry.monthly;
  monthText.textContent = monthLabel(view.month);
  document.getElementById('month-next').disabled = view.month >= lastMonth();
  householdName.textContent = state.household;
  storageNote.hidden = !storage.failed;
  current.module.render(root, current.params);
  window.__shotReady = true;
}

document.getElementById('month-prev').addEventListener('click', () => setMonth(addMonths(view.month, -1)));
document.getElementById('month-next').addEventListener('click', () => {
  if (view.month < lastMonth()) setMonth(addMonths(view.month, 1));
});
document.getElementById('month-today').addEventListener('click', () => setMonth(currentMonth()));

subscribe(draw);
initStore().then(() => {
  window.addEventListener('hashchange', route);
  route();
});
